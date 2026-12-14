import { and, asc, eq, gt, lt } from 'drizzle-orm';
import { assignableRoles } from '$lib/authz/permissions';
import { ROLE_LABELS, type InvitableRole } from '$lib/authz/roles';
import type { SessionUser } from '$lib/server/auth/sessions';
import { randomToken, sha256Hex } from '$lib/server/crypto';
import type { Database } from '$lib/server/db';
import { invitations, memberships, organizations, users } from '$lib/server/db/schema';
import {
	BadRequestError,
	ForbiddenError,
	NotFoundError,
	ProviderError,
	ValidationError
} from '$lib/server/errors';
import { errorDetails } from '$lib/server/logger';
import { RATE_LIMITS } from '$lib/server/rate-limit';
import { recordAudit } from './audit';
import { assertWithinLimit } from './billing';
import type { AppServices } from './container';
import { notifyUser, notifyUsers } from './notifications';
import {
	countSeats,
	listOrganizationAdmins,
	lockOrganization,
	type OrgContext
} from './organizations';
import { userActor, type RequestMeta } from './types';

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const invitationPath = (token: string) => `/invite/${token}`;

export type Invitation = typeof invitations.$inferSelect;

export interface CreateInvitationResult {
	invitation: Invitation;
	/** False when the email transport failed; the invitation still exists and can be resent. */
	emailSent: boolean;
}

export async function createInvitation(
	s: AppServices,
	ctx: OrgContext,
	input: { email: string; role: InvitableRole },
	meta: RequestMeta
): Promise<CreateInvitationResult> {
	await s.rateLimiter.enforce(RATE_LIMITS.invitations, ctx.organization.id);
	if (!assignableRoles(ctx.membership.role).includes(input.role)) {
		throw new ForbiddenError(`You cannot invite people as ${ROLE_LABELS[input.role]}.`);
	}

	const token = randomToken();
	const invitation = await s.db.transaction(async (tx) => {
		await lockOrganization(tx, ctx.organization.id);

		const [existingMember] = await tx
			.select({ id: memberships.id })
			.from(memberships)
			.innerJoin(users, eq(users.id, memberships.userId))
			.where(and(eq(memberships.organizationId, ctx.organization.id), eq(users.email, input.email)))
			.limit(1);
		if (existingMember) {
			throw new ValidationError({
				email: ['This person is already a member of the organization.']
			});
		}

		const [pendingForEmail] = await tx
			.select({ id: invitations.id })
			.from(invitations)
			.where(
				and(eq(invitations.organizationId, ctx.organization.id), eq(invitations.email, input.email))
			)
			.limit(1);
		if (!pendingForEmail) {
			const seats = await countSeats(tx, ctx.organization.id);
			await assertWithinLimit(
				s,
				tx,
				ctx.organization.id,
				'members',
				seats.members + seats.pendingInvitations
			);
		}

		const values = {
			organizationId: ctx.organization.id,
			email: input.email,
			role: input.role,
			tokenHash: sha256Hex(token),
			invitedByUserId: ctx.user.id,
			expiresAt: new Date(Date.now() + INVITATION_TTL_MS)
		};
		// Re-inviting replaces the previous invitation (new token, role and expiry).
		const [row] = await tx
			.insert(invitations)
			.values(values)
			.onConflictDoUpdate({
				target: [invitations.organizationId, invitations.email],
				set: { ...values, createdAt: new Date() }
			})
			.returning();

		await recordAudit(tx, {
			organizationId: ctx.organization.id,
			actor: ctx.actor,
			action: 'invitation.created',
			resource: { type: 'invitation', id: row.id },
			metadata: { email: input.email, role: input.role },
			meta
		});
		return row;
	});

	const emailSent = await sendInvitationEmail(s, ctx, invitation, token);

	// If the invitee already has an account, also tell them in-app.
	const [invitee] = await s.db
		.select({ id: users.id })
		.from(users)
		.where(eq(users.email, input.email))
		.limit(1);
	if (invitee) {
		await notifyUser(s, invitee.id, {
			category: 'membership',
			type: 'invitation.received',
			title: `You're invited to join ${ctx.organization.name}`,
			body: `${ctx.user.name} invited you as ${ROLE_LABELS[input.role]}.`,
			link: '/app/invitations'
		});
	}
	return { invitation, emailSent };
}

async function sendInvitationEmail(
	s: AppServices,
	ctx: OrgContext,
	invitation: Invitation,
	token: string
): Promise<boolean> {
	try {
		await s.email.sendInvitationEmail(invitation.email, {
			organizationName: ctx.organization.name,
			inviterName: ctx.user.name,
			role: invitation.role,
			url: `${s.config.appUrl}${invitationPath(token)}`
		});
		return true;
	} catch (error) {
		s.logger.error('Invitation email failed', {
			invitationId: invitation.id,
			error: errorDetails(error)
		});
		return false;
	}
}

export async function resendInvitation(
	s: AppServices,
	ctx: OrgContext,
	invitationId: string,
	meta: RequestMeta
): Promise<void> {
	await s.rateLimiter.enforce(RATE_LIMITS.invitations, ctx.organization.id);
	const token = randomToken();
	const [invitation] = await s.db
		.update(invitations)
		.set({ tokenHash: sha256Hex(token), expiresAt: new Date(Date.now() + INVITATION_TTL_MS) })
		.where(
			and(eq(invitations.id, invitationId), eq(invitations.organizationId, ctx.organization.id))
		)
		.returning();
	if (!invitation) throw new NotFoundError('Invitation not found.');

	await recordAudit(s.db, {
		organizationId: ctx.organization.id,
		actor: ctx.actor,
		action: 'invitation.resent',
		resource: { type: 'invitation', id: invitation.id },
		metadata: { email: invitation.email },
		meta
	});
	if (!(await sendInvitationEmail(s, ctx, invitation, token))) {
		throw new ProviderError(
			'email',
			'The invitation was renewed, but the email could not be sent. Try again later.'
		);
	}
}

export async function revokeInvitation(
	s: AppServices,
	ctx: OrgContext,
	invitationId: string,
	meta: RequestMeta
): Promise<void> {
	const [deleted] = await s.db
		.delete(invitations)
		.where(
			and(eq(invitations.id, invitationId), eq(invitations.organizationId, ctx.organization.id))
		)
		.returning();
	if (!deleted) throw new NotFoundError('Invitation not found.');
	await recordAudit(s.db, {
		organizationId: ctx.organization.id,
		actor: ctx.actor,
		action: 'invitation.revoked',
		resource: { type: 'invitation', id: deleted.id },
		metadata: { email: deleted.email },
		meta
	});
}

export async function listOrganizationInvitations(db: Database, organizationId: string) {
	return db
		.select({
			id: invitations.id,
			email: invitations.email,
			role: invitations.role,
			expiresAt: invitations.expiresAt,
			createdAt: invitations.createdAt,
			invitedBy: users.name
		})
		.from(invitations)
		.leftJoin(users, eq(users.id, invitations.invitedByUserId))
		.where(eq(invitations.organizationId, organizationId))
		.orderBy(asc(invitations.email));
}

/** Public details for the /invite/[token] page. */
export async function findInvitationByToken(db: Database, token: string) {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
	const [row] = await db
		.select({
			invitation: invitations,
			organization: { id: organizations.id, name: organizations.name, slug: organizations.slug },
			inviterName: users.name
		})
		.from(invitations)
		.innerJoin(organizations, eq(organizations.id, invitations.organizationId))
		.leftJoin(users, eq(users.id, invitations.invitedByUserId))
		.where(eq(invitations.tokenHash, sha256Hex(token)))
		.limit(1);
	if (!row) return null;
	return { ...row, expired: row.invitation.expiresAt.getTime() <= Date.now() };
}

/** Pending invitations addressed to a (verified) email — shown in-app and during onboarding. */
export async function listInvitationsForEmail(db: Database, email: string) {
	return db
		.select({
			id: invitations.id,
			role: invitations.role,
			expiresAt: invitations.expiresAt,
			organizationName: organizations.name,
			organizationSlug: organizations.slug,
			inviterName: users.name
		})
		.from(invitations)
		.innerJoin(organizations, eq(organizations.id, invitations.organizationId))
		.leftJoin(users, eq(users.id, invitations.invitedByUserId))
		.where(and(eq(invitations.email, email), gt(invitations.expiresAt, new Date())))
		.orderBy(asc(organizations.name));
}

/**
 * Accepts an invitation for the signed-in user. The invitation must be addressed to the
 * user's email. Accepting by token (from the email link) proves control of the address;
 * accepting in-app by id requires a verified email.
 */
export async function acceptInvitation(
	s: AppServices,
	user: SessionUser,
	ref: { token: string } | { invitationId: string },
	meta: RequestMeta
): Promise<{ organizationSlug: string }> {
	// In-app acceptance by id only ever sees invitations addressed to the user's own email, so
	// someone else's invitation id behaves like a non-existent one (and reveals no address).
	// The token path keeps the explicit "sent to another address" message below: the token
	// holder already saw that address on the invitation page.
	const where =
		'token' in ref
			? eq(invitations.tokenHash, sha256Hex(ref.token))
			: and(eq(invitations.id, ref.invitationId), eq(invitations.email, user.email));

	const result = await s.db.transaction(async (tx) => {
		const [invitation] = await tx.select().from(invitations).where(where).for('update').limit(1);
		if (!invitation) throw new NotFoundError('This invitation does not exist or was already used.');
		if (invitation.expiresAt.getTime() <= Date.now()) {
			throw new BadRequestError('This invitation has expired. Ask for a new one.');
		}
		if (invitation.email !== user.email) {
			throw new ForbiddenError(
				`This invitation was sent to ${invitation.email}, but you are signed in as ${user.email}.`
			);
		}
		if ('invitationId' in ref && !user.emailVerified) {
			throw new ForbiddenError('Verify your email address before accepting invitations.');
		}

		const [organization] = await tx
			.select({ id: organizations.id, name: organizations.name, slug: organizations.slug })
			.from(organizations)
			.where(eq(organizations.id, invitation.organizationId));

		const [existing] = await tx
			.select({ id: memberships.id })
			.from(memberships)
			.where(
				and(
					eq(memberships.organizationId, invitation.organizationId),
					eq(memberships.userId, user.id)
				)
			)
			.limit(1);
		await tx.delete(invitations).where(eq(invitations.id, invitation.id));
		if (existing) return { organization, joined: false, role: invitation.role };

		await tx.insert(memberships).values({
			organizationId: invitation.organizationId,
			userId: user.id,
			role: invitation.role,
			lastAccessedAt: new Date()
		});
		if ('token' in ref && !user.emailVerified) {
			await tx.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, user.id));
		}
		await recordAudit(tx, {
			organizationId: invitation.organizationId,
			actor: userActor(user),
			action: 'invitation.accepted',
			resource: { type: 'invitation', id: invitation.id },
			metadata: { email: invitation.email, role: invitation.role },
			meta
		});
		await recordAudit(tx, {
			organizationId: invitation.organizationId,
			actor: userActor(user),
			action: 'member.joined',
			resource: { type: 'user', id: user.id },
			metadata: { member: user.name, role: invitation.role },
			meta
		});
		return { organization, joined: true, role: invitation.role };
	});

	if (result.joined) {
		const admins = await listOrganizationAdmins(s.db, result.organization.id);
		await notifyUsers(
			s,
			admins.filter((id) => id !== user.id),
			{
				organizationId: result.organization.id,
				category: 'membership',
				type: 'member.joined',
				title: `${user.name} joined ${result.organization.name}`,
				body: `${user.name} (${user.email}) accepted an invitation as ${ROLE_LABELS[result.role]}.`,
				link: `/app/${result.organization.slug}/members`
			}
		);
	}
	return { organizationSlug: result.organization.slug };
}

export async function declineInvitation(
	s: AppServices,
	user: SessionUser,
	invitationId: string,
	meta: RequestMeta
): Promise<void> {
	const [deleted] = await s.db
		.delete(invitations)
		.where(and(eq(invitations.id, invitationId), eq(invitations.email, user.email)))
		.returning();
	if (!deleted) throw new NotFoundError('Invitation not found.');
	await recordAudit(s.db, {
		organizationId: deleted.organizationId,
		actor: userActor(user),
		action: 'invitation.declined',
		resource: { type: 'invitation', id: deleted.id },
		metadata: { email: deleted.email },
		meta
	});
}

export async function deleteExpiredInvitations(db: Database, graceDays = 30): Promise<number> {
	const cutoff = new Date(Date.now() - graceDays * 24 * 60 * 60 * 1000);
	const deleted = await db
		.delete(invitations)
		.where(lt(invitations.expiresAt, cutoff))
		.returning({ id: invitations.id });
	return deleted.length;
}
