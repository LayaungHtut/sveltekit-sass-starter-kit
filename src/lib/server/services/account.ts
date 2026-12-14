import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { verifyPassword } from '$lib/server/auth/password';
import type { SessionUser } from '$lib/server/auth/sessions';
import type { Database } from '$lib/server/db';
import {
	apiKeys,
	auditLogs,
	invitations,
	memberships,
	notificationPreferences,
	notifications,
	organizations,
	projects,
	sessions,
	subscriptions,
	users
} from '$lib/server/db/schema';
import {
	ConflictError,
	NotConfiguredError,
	UnauthorizedError,
	ValidationError
} from '$lib/server/errors';
import { errorDetails } from '$lib/server/logger';
import { RATE_LIMITS } from '$lib/server/rate-limit';
import { IMAGE_TYPES, sniffImageType } from '$lib/server/storage';
import { recordAudit } from './audit';
import { assertNoRenewingSubscription } from './billing';
import { findUserById } from './auth';
import type { AppServices } from './container';
import { userActor, type RequestMeta } from './types';

export const AVATAR_MAX_BYTES = 1024 * 1024;

/**
 * When an account is deleted, its entries in organization audit logs are kept (organizations
 * need their history) but the actor label, IP address and user agent are replaced. Set this to
 * false if your compliance requirements say audit actors must remain identifiable.
 */
export const ANONYMIZE_AUDIT_ON_ACCOUNT_DELETION = true;

export async function updateProfile(
	s: AppServices,
	user: SessionUser,
	input: { name: string },
	meta: RequestMeta
): Promise<void> {
	if (input.name === user.name) return;
	await s.db.transaction(async (tx) => {
		await tx.update(users).set({ name: input.name }).where(eq(users.id, user.id));
		await recordAudit(tx, {
			organizationId: null,
			actor: userActor(user),
			action: 'account.profile_updated',
			metadata: { name: { from: user.name, to: input.name } },
			meta
		});
	});
}

export async function updateAvatar(
	s: AppServices,
	user: SessionUser,
	file: File,
	meta: RequestMeta
): Promise<string> {
	if (!s.storage)
		throw new NotConfiguredError('File uploads are not configured (STORAGE_PROVIDER=none).');
	if (file.size === 0) throw new ValidationError({ avatar: ['Choose an image to upload.'] });
	if (file.size > AVATAR_MAX_BYTES)
		throw new ValidationError({ avatar: ['Images must be 1 MB or smaller.'] });

	const bytes = new Uint8Array(await file.arrayBuffer());
	const contentType = sniffImageType(bytes);
	if (!contentType)
		throw new ValidationError({ avatar: ['Upload a PNG, JPEG, WebP or GIF image.'] });

	const key = `avatars/${randomUUID()}.${IMAGE_TYPES[contentType]}`;
	await s.storage.put(key, bytes, contentType);
	await s.db.update(users).set({ avatarKey: key }).where(eq(users.id, user.id));
	await recordAudit(s.db, {
		organizationId: null,
		actor: userActor(user),
		action: 'account.profile_updated',
		metadata: { avatar: 'updated' },
		meta
	});
	await deleteStoredFile(s, user.avatarKey);
	return key;
}

export async function removeAvatar(
	s: AppServices,
	user: SessionUser,
	meta: RequestMeta
): Promise<void> {
	if (!user.avatarKey) return;
	await s.db.update(users).set({ avatarKey: null }).where(eq(users.id, user.id));
	await recordAudit(s.db, {
		organizationId: null,
		actor: userActor(user),
		action: 'account.profile_updated',
		metadata: { avatar: 'removed' },
		meta
	});
	await deleteStoredFile(s, user.avatarKey);
}

async function deleteStoredFile(s: AppServices, key: string | null): Promise<void> {
	if (!key || !s.storage) return;
	try {
		await s.storage.delete(key);
	} catch (error) {
		s.logger.warn('Could not delete stored file', { key, error: errorDetails(error) });
	}
}

// --- Account deletion ------------------------------------------------------------------------

export interface OrganizationImpact {
	id: string;
	name: string;
	slug: string;
	memberCount: number;
}

export interface DeletionPreview {
	/** Organizations where the user is the only owner but not the only member: must be resolved first. */
	blocking: OrganizationImpact[];
	/** Organizations where the user is the only member: deleted together with the account. */
	deleted: OrganizationImpact[];
	/** Organizations the user simply leaves. */
	left: OrganizationImpact[];
}

export async function accountDeletionPreview(
	db: Database,
	userId: string
): Promise<DeletionPreview> {
	const rows = await db
		.select({
			id: organizations.id,
			name: organizations.name,
			slug: organizations.slug,
			role: memberships.role,
			memberCount: sql<number>`(select count(*)::int from ${memberships} m where m.organization_id = ${organizations.id})`,
			ownerCount: sql<number>`(select count(*)::int from ${memberships} m where m.organization_id = ${organizations.id} and m.role = 'owner')`
		})
		.from(memberships)
		.innerJoin(organizations, eq(organizations.id, memberships.organizationId))
		.where(eq(memberships.userId, userId))
		.orderBy(asc(organizations.name));

	const preview: DeletionPreview = { blocking: [], deleted: [], left: [] };
	for (const row of rows) {
		const impact = {
			id: row.id,
			name: row.name,
			slug: row.slug,
			memberCount: Number(row.memberCount)
		};
		if (Number(row.memberCount) === 1) preview.deleted.push(impact);
		else if (row.role === 'owner' && Number(row.ownerCount) === 1) preview.blocking.push(impact);
		else preview.left.push(impact);
	}
	return preview;
}

/**
 * Permanently deletes the account. Refuses while the user is the sole owner of an organization
 * that has other members — deleting it would silently destroy their data, and leaving it would
 * orphan it. Organizations where the user is the only member are deleted with the account.
 */
export async function deleteAccount(
	s: AppServices,
	user: SessionUser,
	input: { password: string },
	meta: RequestMeta
): Promise<DeletionPreview> {
	await s.rateLimiter.enforce(RATE_LIMITS.sensitiveAction, user.id);
	const record = await findUserById(s.db, user.id);
	if (!record) throw new UnauthorizedError();
	if (!(await verifyPassword(record.passwordHash, input.password))) {
		throw new ValidationError({ password: ['Your password is incorrect.'] });
	}

	const preview = await s.db.transaction(async (tx) => {
		const preview = await accountDeletionPreview(tx, user.id);
		if (preview.blocking.length > 0) {
			throw new ConflictError(
				`You are the only owner of ${preview.blocking.map((o) => o.name).join(', ')}. Make someone else an owner or delete ${preview.blocking.length === 1 ? 'that organization' : 'those organizations'} first.`
			);
		}
		// Organizations deleted together with the account must not leave a renewing subscription.
		await assertNoRenewingSubscription(tx, preview.deleted);

		for (const organization of preview.left) {
			await recordAudit(tx, {
				organizationId: organization.id,
				actor: userActor(user),
				action: 'member.left',
				resource: { type: 'user', id: user.id },
				metadata: { member: user.name, reason: 'account_deleted' },
				meta
			});
		}
		if (ANONYMIZE_AUDIT_ON_ACCOUNT_DELETION) {
			await tx
				.update(auditLogs)
				.set({ actorLabel: 'Deleted user', ipAddress: null, userAgent: null })
				.where(and(eq(auditLogs.actorUserId, user.id), isNotNull(auditLogs.organizationId)));
		}
		// The personal security log belongs to the user and goes with the account.
		await tx
			.delete(auditLogs)
			.where(and(eq(auditLogs.actorUserId, user.id), isNull(auditLogs.organizationId)));
		if (preview.deleted.length > 0) {
			await tx.delete(organizations).where(
				inArray(
					organizations.id,
					preview.deleted.map((o) => o.id)
				)
			);
		}
		// Cascades: sessions, auth tokens, memberships, notifications, preferences.
		await tx.delete(users).where(eq(users.id, user.id));
		return preview;
	});

	await deleteStoredFile(s, record.avatarKey);
	s.logger.info('Account deleted', {
		userId: user.id,
		organizationsDeleted: preview.deleted.length
	});
	return preview;
}

// --- Data export -----------------------------------------------------------------------------

/** Everything stored about a user, as portable JSON (GDPR Art. 15/20 style export). */
export async function exportUserData(s: AppServices, user: SessionUser, meta: RequestMeta) {
	const db = s.db;
	const [profile] = await db
		.select({
			id: users.id,
			email: users.email,
			name: users.name,
			emailVerifiedAt: users.emailVerifiedAt,
			avatarKey: users.avatarKey,
			onboardingCompletedAt: users.onboardingCompletedAt,
			createdAt: users.createdAt,
			updatedAt: users.updatedAt
		})
		.from(users)
		.where(eq(users.id, user.id));

	const [
		membershipRows,
		sessionRows,
		notificationRows,
		preferenceRows,
		securityLog,
		createdProjects
	] = await Promise.all([
		db
			.select({
				organization: organizations.name,
				slug: organizations.slug,
				role: memberships.role,
				joinedAt: memberships.createdAt
			})
			.from(memberships)
			.innerJoin(organizations, eq(organizations.id, memberships.organizationId))
			.where(eq(memberships.userId, user.id)),
		db
			.select({
				createdAt: sessions.createdAt,
				lastSeenAt: sessions.lastSeenAt,
				expiresAt: sessions.expiresAt,
				ipAddress: sessions.ipAddress,
				userAgent: sessions.userAgent
			})
			.from(sessions)
			.where(eq(sessions.userId, user.id)),
		db
			.select()
			.from(notifications)
			.where(eq(notifications.userId, user.id))
			.orderBy(desc(notifications.createdAt)),
		db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, user.id)),
		db
			.select()
			.from(auditLogs)
			.where(and(eq(auditLogs.actorUserId, user.id), isNull(auditLogs.organizationId)))
			.orderBy(desc(auditLogs.createdAt)),
		db
			.select({
				id: projects.id,
				name: projects.name,
				organization: organizations.name,
				createdAt: projects.createdAt
			})
			.from(projects)
			.innerJoin(organizations, eq(organizations.id, projects.organizationId))
			.where(eq(projects.createdByUserId, user.id))
	]);

	await recordAudit(db, {
		organizationId: null,
		actor: userActor(user),
		action: 'account.data_exported',
		meta
	});

	return {
		format: 'saasforge.user-export.v1',
		exportedAt: new Date().toISOString(),
		profile,
		memberships: membershipRows,
		sessions: sessionRows,
		notifications: notificationRows,
		notificationPreferences: preferenceRows,
		securityLog,
		projectsCreated: createdProjects
	};
}

/** Maximum audit entries included in an organization export (keeps the response bounded). */
export const EXPORT_AUDIT_LIMIT = 10_000;

export async function exportOrganizationData(
	s: AppServices,
	input: { organizationId: string; actor: SessionUser },
	meta: RequestMeta
) {
	const db = s.db;
	const orgId = input.organizationId;
	const [organization] = await db.select().from(organizations).where(eq(organizations.id, orgId));
	const [memberRows, invitationRows, projectRows, keyRows, subscriptionRows, auditRows] =
		await Promise.all([
			db
				.select({
					name: users.name,
					email: users.email,
					role: memberships.role,
					joinedAt: memberships.createdAt
				})
				.from(memberships)
				.innerJoin(users, eq(users.id, memberships.userId))
				.where(eq(memberships.organizationId, orgId)),
			db
				.select({
					email: invitations.email,
					role: invitations.role,
					expiresAt: invitations.expiresAt,
					createdAt: invitations.createdAt
				})
				.from(invitations)
				.where(eq(invitations.organizationId, orgId)),
			db
				.select()
				.from(projects)
				.where(eq(projects.organizationId, orgId))
				.orderBy(asc(projects.createdAt)),
			// Never export key hashes.
			db
				.select({
					id: apiKeys.id,
					name: apiKeys.name,
					keyPrefix: apiKeys.keyPrefix,
					scopes: apiKeys.scopes,
					createdAt: apiKeys.createdAt,
					expiresAt: apiKeys.expiresAt,
					lastUsedAt: apiKeys.lastUsedAt,
					revokedAt: apiKeys.revokedAt
				})
				.from(apiKeys)
				.where(eq(apiKeys.organizationId, orgId)),
			db.select().from(subscriptions).where(eq(subscriptions.organizationId, orgId)),
			db
				.select()
				.from(auditLogs)
				.where(eq(auditLogs.organizationId, orgId))
				.orderBy(desc(auditLogs.createdAt))
				.limit(EXPORT_AUDIT_LIMIT)
		]);

	await recordAudit(db, {
		organizationId: orgId,
		actor: userActor(input.actor),
		action: 'organization.data_exported',
		meta
	});

	return {
		format: 'saasforge.organization-export.v1',
		exportedAt: new Date().toISOString(),
		organization,
		members: memberRows,
		pendingInvitations: invitationRows,
		projects: projectRows,
		apiKeys: keyRows,
		subscription: subscriptionRows[0] ?? null,
		auditLog: { entries: auditRows, truncated: auditRows.length === EXPORT_AUDIT_LIMIT }
	};
}
