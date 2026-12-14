import { and, asc, count, desc, eq, gt, sql } from 'drizzle-orm';
import { canChangeRole, canRemoveMember } from '$lib/authz/permissions';
import { ROLE_LABELS, type Role } from '$lib/authz/roles';
import type { SessionUser } from '$lib/server/auth/sessions';
import type { Database } from '$lib/server/db';
import { invitations, memberships, organizations, users } from '$lib/server/db/schema';
import {
	ForbiddenError,
	isUniqueViolation,
	NotFoundError,
	ValidationError
} from '$lib/server/errors';
import { RESERVED_SLUGS } from '$lib/validation/common';
import { slugify } from '$lib/utils/slug';
import { randomToken } from '$lib/server/crypto';
import { recordAudit } from './audit';
import { assertNoRenewingSubscription } from './billing';
import type { AppServices } from './container';
import { notifyUser, notifyUsers } from './notifications';
import { userActor, type Actor, type RequestMeta } from './types';

export type Organization = typeof organizations.$inferSelect;
export type Membership = typeof memberships.$inferSelect;

/**
 * Everything an org-scoped request knows about its tenant. Built once per request by
 * `requireOrgContext()` from the URL slug *and* the signed-in user's membership, so a user can
 * only ever obtain a context for an organization they belong to.
 */
export interface OrgContext {
	organization: Pick<Organization, 'id' | 'name' | 'slug' | 'createdAt'>;
	membership: Pick<Membership, 'id' | 'role' | 'userId' | 'lastAccessedAt'>;
	user: SessionUser;
	actor: Actor;
}

/**
 * Serializes membership and plan-limit changes for one organization by locking its row.
 * Without it, two owners demoting each other at the same moment could both pass the
 * "at least one owner" check.
 */
export async function lockOrganization(tx: Database, organizationId: string): Promise<void> {
	await tx
		.select({ id: organizations.id })
		.from(organizations)
		.where(eq(organizations.id, organizationId))
		.for('update');
}

async function isSlugTaken(db: Database, slug: string): Promise<boolean> {
	const [row] = await db
		.select({ id: organizations.id })
		.from(organizations)
		.where(eq(organizations.slug, slug))
		.limit(1);
	return Boolean(row);
}

export async function generateUniqueSlug(db: Database, name: string): Promise<string> {
	let base = slugify(name, 40);
	if (base.length < 3) base = `${base || 'org'}-team`.replace(/^-/, '');
	if (RESERVED_SLUGS.has(base)) base = `${base}-team`;
	for (const candidate of [base, `${base}-2`, `${base}-3`]) {
		if (!(await isSlugTaken(db, candidate))) return candidate;
	}
	return `${base}-${
		randomToken(4)
			.toLowerCase()
			.replace(/[^a-z0-9]/g, '')
			.slice(0, 4) || 'x1'
	}`;
}

const slugTaken = () =>
	new ValidationError({ slug: ['This URL is already taken. Choose another.'] });

export async function createOrganization(
	s: AppServices,
	user: Pick<SessionUser, 'id' | 'email'>,
	input: { name: string; slug?: string },
	meta: RequestMeta
): Promise<Organization> {
	const slug = input.slug ?? (await generateUniqueSlug(s.db, input.name));
	if (input.slug && (await isSlugTaken(s.db, input.slug))) throw slugTaken();

	try {
		return await s.db.transaction(async (tx) => {
			const [organization] = await tx
				.insert(organizations)
				.values({ name: input.name, slug })
				.returning();
			await tx.insert(memberships).values({
				organizationId: organization.id,
				userId: user.id,
				role: 'owner',
				lastAccessedAt: new Date()
			});
			await recordAudit(tx, {
				organizationId: organization.id,
				actor: userActor(user),
				action: 'organization.created',
				resource: { type: 'organization', id: organization.id },
				metadata: { name: organization.name, slug: organization.slug },
				meta
			});
			return organization;
		});
	} catch (error) {
		if (isUniqueViolation(error)) throw slugTaken();
		throw error;
	}
}

export interface UserOrganization {
	id: string;
	name: string;
	slug: string;
	role: Role;
}

export async function listUserOrganizations(
	db: Database,
	userId: string
): Promise<UserOrganization[]> {
	return db
		.select({
			id: organizations.id,
			name: organizations.name,
			slug: organizations.slug,
			role: memberships.role
		})
		.from(memberships)
		.innerJoin(organizations, eq(organizations.id, memberships.organizationId))
		.where(eq(memberships.userId, userId))
		.orderBy(asc(organizations.name));
}

/** The tenant lookup: returns nothing unless `userId` is a member of the organization. */
export async function findMembershipBySlug(db: Database, userId: string, slug: string) {
	const [row] = await db
		.select({
			organization: {
				id: organizations.id,
				name: organizations.name,
				slug: organizations.slug,
				createdAt: organizations.createdAt
			},
			membership: {
				id: memberships.id,
				role: memberships.role,
				userId: memberships.userId,
				lastAccessedAt: memberships.lastAccessedAt
			}
		})
		.from(organizations)
		.innerJoin(
			memberships,
			and(eq(memberships.organizationId, organizations.id), eq(memberships.userId, userId))
		)
		.where(eq(organizations.slug, slug))
		.limit(1);
	return row ?? null;
}

/** The organization `/app` should open: the one used most recently. */
export async function defaultOrganizationSlug(
	db: Database,
	userId: string
): Promise<string | null> {
	const [row] = await db
		.select({ slug: organizations.slug })
		.from(memberships)
		.innerJoin(organizations, eq(organizations.id, memberships.organizationId))
		.where(eq(memberships.userId, userId))
		.orderBy(sql`${memberships.lastAccessedAt} desc nulls last`, asc(memberships.createdAt))
		.limit(1);
	return row?.slug ?? null;
}

const TOUCH_INTERVAL_MS = 60_000;

export async function touchMembership(
	db: Database,
	membership: { id: string; lastAccessedAt: Date | null }
): Promise<void> {
	if (
		membership.lastAccessedAt &&
		Date.now() - membership.lastAccessedAt.getTime() < TOUCH_INTERVAL_MS
	)
		return;
	await db
		.update(memberships)
		.set({ lastAccessedAt: new Date() })
		.where(eq(memberships.id, membership.id));
}

export async function updateOrganization(
	s: AppServices,
	ctx: OrgContext,
	input: { name: string; slug: string },
	meta: RequestMeta
): Promise<Organization> {
	const changes: Record<string, { from: string; to: string }> = {};
	if (input.name !== ctx.organization.name)
		changes.name = { from: ctx.organization.name, to: input.name };
	if (input.slug !== ctx.organization.slug) {
		if (await isSlugTaken(s.db, input.slug)) throw slugTaken();
		changes.slug = { from: ctx.organization.slug, to: input.slug };
	}

	try {
		return await s.db.transaction(async (tx) => {
			const [organization] = await tx
				.update(organizations)
				.set({ name: input.name, slug: input.slug })
				.where(eq(organizations.id, ctx.organization.id))
				.returning();
			if (Object.keys(changes).length > 0) {
				await recordAudit(tx, {
					organizationId: organization.id,
					actor: ctx.actor,
					action: 'organization.updated',
					resource: { type: 'organization', id: organization.id },
					metadata: { changes },
					meta
				});
			}
			return organization;
		});
	} catch (error) {
		if (isUniqueViolation(error)) throw slugTaken();
		throw error;
	}
}

/**
 * Deletes the organization and — through ON DELETE CASCADE — everything it owns (projects,
 * memberships, invitations, API keys, its audit log, notifications, subscription row).
 * The deletion itself is recorded in the actor's personal security log, which survives.
 */
export async function deleteOrganization(
	s: AppServices,
	ctx: OrgContext,
	meta: RequestMeta
): Promise<void> {
	const otherMembers = await s.db
		.select({ userId: memberships.userId })
		.from(memberships)
		.where(eq(memberships.organizationId, ctx.organization.id));

	await s.db.transaction(async (tx) => {
		await assertNoRenewingSubscription(tx, [ctx.organization]);
		await recordAudit(tx, {
			organizationId: null,
			actor: ctx.actor,
			action: 'organization.deleted',
			resource: { type: 'organization', id: ctx.organization.id },
			metadata: { name: ctx.organization.name, slug: ctx.organization.slug },
			meta
		});
		await tx.delete(organizations).where(eq(organizations.id, ctx.organization.id));
	});

	await notifyUsers(
		s,
		otherMembers.map((m) => m.userId).filter((id) => id !== ctx.user.id),
		{
			category: 'membership',
			type: 'organization.deleted',
			title: `${ctx.organization.name} was deleted`,
			body: `${ctx.user.name} deleted the organization. You no longer have access to it.`
		}
	);
}

// --- Members ---------------------------------------------------------------------------------

export interface MemberRow {
	membershipId: string;
	userId: string;
	name: string;
	email: string;
	avatarKey: string | null;
	role: Role;
	joinedAt: Date;
}

export async function listMembers(db: Database, organizationId: string): Promise<MemberRow[]> {
	return db
		.select({
			membershipId: memberships.id,
			userId: users.id,
			name: users.name,
			email: users.email,
			avatarKey: users.avatarKey,
			role: memberships.role,
			joinedAt: memberships.createdAt
		})
		.from(memberships)
		.innerJoin(users, eq(users.id, memberships.userId))
		.where(eq(memberships.organizationId, organizationId))
		.orderBy(
			sql`case ${memberships.role} when 'owner' then 0 when 'admin' then 1 else 2 end`,
			asc(users.name)
		);
}

async function countOwners(tx: Database, organizationId: string): Promise<number> {
	const [{ total }] = await tx
		.select({ total: count() })
		.from(memberships)
		.where(and(eq(memberships.organizationId, organizationId), eq(memberships.role, 'owner')));
	return total;
}

/** Loads a membership *of this organization* — ids from other tenants resolve to 404. */
async function getMembershipInOrg(tx: Database, organizationId: string, membershipId: string) {
	const [row] = await tx
		.select({
			id: memberships.id,
			role: memberships.role,
			userId: memberships.userId,
			name: users.name
		})
		.from(memberships)
		.innerJoin(users, eq(users.id, memberships.userId))
		.where(and(eq(memberships.id, membershipId), eq(memberships.organizationId, organizationId)))
		.limit(1);
	if (!row) throw new NotFoundError('Member not found.');
	return row;
}

export async function changeMemberRole(
	s: AppServices,
	ctx: OrgContext,
	input: { membershipId: string; role: Role },
	meta: RequestMeta
): Promise<void> {
	const target = await s.db.transaction(async (tx) => {
		await lockOrganization(tx, ctx.organization.id);
		const target = await getMembershipInOrg(tx, ctx.organization.id, input.membershipId);
		const rule = canChangeRole({
			actorRole: ctx.membership.role,
			targetRole: target.role,
			newRole: input.role,
			isSelf: target.userId === ctx.user.id,
			ownerCount: await countOwners(tx, ctx.organization.id)
		});
		if (!rule.allowed) throw new ForbiddenError(rule.reason);

		await tx.update(memberships).set({ role: input.role }).where(eq(memberships.id, target.id));
		await recordAudit(tx, {
			organizationId: ctx.organization.id,
			actor: ctx.actor,
			action: 'member.role_changed',
			resource: { type: 'membership', id: target.id },
			metadata: { member: target.name, from: target.role, to: input.role },
			meta
		});
		return target;
	});

	if (target.userId !== ctx.user.id) {
		await notifyUser(s, target.userId, {
			organizationId: ctx.organization.id,
			category: 'membership',
			type: 'member.role_changed',
			title: `Your role in ${ctx.organization.name} changed`,
			body: `${ctx.user.name} changed your role from ${ROLE_LABELS[target.role]} to ${ROLE_LABELS[input.role]}.`,
			link: `/app/${ctx.organization.slug}`
		});
	}
}

export async function removeMember(
	s: AppServices,
	ctx: OrgContext,
	membershipId: string,
	meta: RequestMeta
): Promise<{ left: boolean }> {
	const target = await s.db.transaction(async (tx) => {
		await lockOrganization(tx, ctx.organization.id);
		const target = await getMembershipInOrg(tx, ctx.organization.id, membershipId);
		const isSelf = target.userId === ctx.user.id;
		const rule = canRemoveMember({
			actorRole: ctx.membership.role,
			targetRole: target.role,
			isSelf,
			ownerCount: await countOwners(tx, ctx.organization.id)
		});
		if (!rule.allowed) throw new ForbiddenError(rule.reason);

		await tx.delete(memberships).where(eq(memberships.id, target.id));
		await recordAudit(tx, {
			organizationId: ctx.organization.id,
			actor: ctx.actor,
			action: isSelf ? 'member.left' : 'member.removed',
			resource: { type: 'membership', id: target.id },
			metadata: { member: target.name, role: target.role },
			meta
		});
		return { ...target, isSelf };
	});

	if (!target.isSelf) {
		await notifyUser(s, target.userId, {
			category: 'membership',
			type: 'member.removed',
			title: `You were removed from ${ctx.organization.name}`,
			body: `${ctx.user.name} removed you from the organization.`
		});
	}
	return { left: target.isSelf };
}

/** User ids of owners and admins — recipients of organization-level notifications. */
export async function listOrganizationAdmins(
	db: Database,
	organizationId: string
): Promise<string[]> {
	const rows = await db
		.select({ userId: memberships.userId })
		.from(memberships)
		.where(
			and(
				eq(memberships.organizationId, organizationId),
				sql`${memberships.role} in ('owner', 'admin')`
			)
		);
	return rows.map((row) => row.userId);
}

export async function countSeats(
	db: Database,
	organizationId: string
): Promise<{ members: number; pendingInvitations: number }> {
	const [[{ members }], [{ pending }]] = await Promise.all([
		db
			.select({ members: count() })
			.from(memberships)
			.where(eq(memberships.organizationId, organizationId)),
		db
			.select({ pending: count() })
			.from(invitations)
			.where(
				and(eq(invitations.organizationId, organizationId), gt(invitations.expiresAt, new Date()))
			)
	]);
	return { members, pendingInvitations: pending };
}

export async function recentlyJoinedMembers(db: Database, organizationId: string, limit = 5) {
	return db
		.select({
			name: users.name,
			email: users.email,
			role: memberships.role,
			joinedAt: memberships.createdAt
		})
		.from(memberships)
		.innerJoin(users, eq(users.id, memberships.userId))
		.where(eq(memberships.organizationId, organizationId))
		.orderBy(desc(memberships.createdAt))
		.limit(limit);
}

/**
 * Where a signed-in user "lives": their most recent organization, or onboarding.
 * Redirect here directly (instead of to `/app`) when a flash message must survive — `/app`
 * itself redirects again, and the intermediate response would consume the message.
 */
export async function homePath(db: Database, userId: string): Promise<string> {
	const slug = await defaultOrganizationSlug(db, userId);
	return slug ? `/app/${slug}` : '/onboarding';
}
