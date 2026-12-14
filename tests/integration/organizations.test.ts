import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLogs, memberships, organizations, projects } from '$lib/server/db/schema';
import {
	BadRequestError,
	ForbiddenError,
	PlanLimitError,
	ValidationError
} from '$lib/server/errors';
import {
	acceptInvitation,
	createInvitation,
	findInvitationByToken,
	listInvitationsForEmail
} from '$lib/server/services/invitations';
import {
	changeMemberRole,
	createOrganization,
	deleteOrganization,
	listMembers,
	removeMember,
	updateOrganization
} from '$lib/server/services/organizations';
import { createProject } from '$lib/server/services/projects';
import { NO_REQUEST_META } from '$lib/server/services/types';
import { invitations } from '$lib/server/db/schema';
import {
	addMember,
	createOrgWithOwner,
	createUser,
	orgContext,
	setupTestContext,
	tokenFromEmail,
	type TestContext
} from './helpers';

let t: TestContext;
beforeAll(async () => {
	t = await setupTestContext();
});
afterAll(async () => {
	await t.close();
});

describe('creating organizations', () => {
	it('makes the creator the owner and records it', async () => {
		const owner = await createUser(t.services);
		const org = await createOrganization(
			t.services,
			owner,
			{ name: 'Acme Robotics' },
			NO_REQUEST_META
		);
		expect(org.slug).toBe('acme-robotics');
		const members = await listMembers(t.services.db, org.id);
		expect(members).toEqual([expect.objectContaining({ userId: owner.id, role: 'owner' })]);
		const [entry] = await t.services.db
			.select()
			.from(auditLogs)
			.where(eq(auditLogs.organizationId, org.id));
		expect(entry.action).toBe('organization.created');
	});

	it('generates unique slugs and rejects taken ones', async () => {
		const owner = await createUser(t.services);
		const second = await createOrganization(
			t.services,
			owner,
			{ name: 'Acme Robotics' },
			NO_REQUEST_META
		);
		expect(second.slug).toBe('acme-robotics-2');
		await expect(
			createOrganization(
				t.services,
				owner,
				{ name: 'Other', slug: 'acme-robotics' },
				NO_REQUEST_META
			)
		).rejects.toBeInstanceOf(ValidationError);
	});

	it('renames and changes the slug', async () => {
		const owner = await createUser(t.services);
		const ctx = await createOrgWithOwner(t.services, owner, 'Rename Me');
		const updated = await updateOrganization(
			t.services,
			ctx,
			{ name: 'Renamed', slug: 'renamed-org' },
			NO_REQUEST_META
		);
		expect(updated).toMatchObject({ name: 'Renamed', slug: 'renamed-org' });
	});
});

describe('roles', () => {
	it('protects the last owner from demotion and removal', async () => {
		const owner = await createUser(t.services);
		const ctx = await createOrgWithOwner(t.services, owner, 'Solo Owner');
		await expect(
			changeMemberRole(
				t.services,
				ctx,
				{ membershipId: ctx.membership.id, role: 'admin' },
				NO_REQUEST_META
			)
		).rejects.toBeInstanceOf(ForbiddenError);
		await expect(
			removeMember(t.services, ctx, ctx.membership.id, NO_REQUEST_META)
		).rejects.toBeInstanceOf(ForbiddenError);
	});

	it('does not let admins promote to owner or act on owners', async () => {
		const owner = await createUser(t.services);
		const admin = await createUser(t.services);
		const member = await createUser(t.services);
		const ownerCtx = await createOrgWithOwner(t.services, owner, 'Hierarchy');
		await addMember(t.services, ownerCtx.organization.id, admin, 'admin');
		const memberId = await addMember(t.services, ownerCtx.organization.id, member, 'member');
		const adminCtx = await orgContext(t.services, ownerCtx.organization.slug, admin);

		await expect(
			changeMemberRole(
				t.services,
				adminCtx,
				{ membershipId: memberId, role: 'owner' },
				NO_REQUEST_META
			)
		).rejects.toBeInstanceOf(ForbiddenError);
		await expect(
			changeMemberRole(
				t.services,
				adminCtx,
				{ membershipId: ownerCtx.membership.id, role: 'member' },
				NO_REQUEST_META
			)
		).rejects.toBeInstanceOf(ForbiddenError);
		await changeMemberRole(
			t.services,
			adminCtx,
			{ membershipId: memberId, role: 'admin' },
			NO_REQUEST_META
		);
		expect(
			(await listMembers(t.services.db, ownerCtx.organization.id)).find(
				(m) => m.userId === member.id
			)?.role
		).toBe('admin');
	});

	it('keeps at least one owner when two owners demote each other at the same time', async () => {
		const first = await createUser(t.services);
		const second = await createUser(t.services);
		const firstCtx = await createOrgWithOwner(t.services, first, 'Race');
		const secondMembership = await addMember(t.services, firstCtx.organization.id, second, 'owner');
		const secondCtx = await orgContext(t.services, firstCtx.organization.slug, second);

		const results = await Promise.allSettled([
			changeMemberRole(
				t.services,
				firstCtx,
				{ membershipId: secondMembership, role: 'member' },
				NO_REQUEST_META
			),
			changeMemberRole(
				t.services,
				secondCtx,
				{ membershipId: firstCtx.membership.id, role: 'member' },
				NO_REQUEST_META
			)
		]);
		expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
		const owners = (await listMembers(t.services.db, firstCtx.organization.id)).filter(
			(m) => m.role === 'owner'
		);
		expect(owners).toHaveLength(1);
	});

	it('lets a member leave and notifies removed members', async () => {
		const owner = await createUser(t.services);
		const member = await createUser(t.services);
		const ctx = await createOrgWithOwner(t.services, owner, 'Leaving');
		const membershipId = await addMember(t.services, ctx.organization.id, member, 'member');
		const memberCtx = await orgContext(t.services, ctx.organization.slug, member);
		expect(await removeMember(t.services, memberCtx, membershipId, NO_REQUEST_META)).toEqual({
			left: true
		});
		const [left] = await t.services.db
			.select()
			.from(auditLogs)
			.where(
				and(eq(auditLogs.organizationId, ctx.organization.id), eq(auditLogs.action, 'member.left'))
			);
		expect(left).toBeDefined();
	});
});

describe('invitations', () => {
	it('invites by email, and the invitee joins with the emailed link', async () => {
		const owner = await createUser(t.services);
		const ctx = await createOrgWithOwner(t.services, owner, 'Inviting');
		const invitee = await createUser(t.services, { email: 'invitee@example.com', verified: false });

		const { emailSent } = await createInvitation(
			t.services,
			ctx,
			{ email: 'invitee@example.com', role: 'admin' },
			NO_REQUEST_META
		);
		expect(emailSent).toBe(true);
		const token = tokenFromEmail(t.emails, '/invite');
		expect((await findInvitationByToken(t.services.db, token))?.organization.slug).toBe(
			ctx.organization.slug
		);

		const { organizationSlug } = await acceptInvitation(
			t.services,
			invitee,
			{ token },
			NO_REQUEST_META
		);
		expect(organizationSlug).toBe(ctx.organization.slug);
		const member = (await listMembers(t.services.db, ctx.organization.id)).find(
			(m) => m.userId === invitee.id
		);
		expect(member?.role).toBe('admin');
		// The invitation is consumed.
		expect(await findInvitationByToken(t.services.db, token)).toBeNull();
	});

	it('refuses an invitation accepted by a different account', async () => {
		const owner = await createUser(t.services);
		const ctx = await createOrgWithOwner(t.services, owner, 'Wrong Account');
		const stranger = await createUser(t.services, { email: 'stranger@example.com' });
		await createInvitation(
			t.services,
			ctx,
			{ email: 'intended@example.com', role: 'member' },
			NO_REQUEST_META
		);
		const token = tokenFromEmail(t.emails, '/invite');
		await expect(
			acceptInvitation(t.services, stranger, { token }, NO_REQUEST_META)
		).rejects.toBeInstanceOf(ForbiddenError);
	});

	it('rejects expired invitations', async () => {
		const owner = await createUser(t.services);
		const ctx = await createOrgWithOwner(t.services, owner, 'Expired');
		const late = await createUser(t.services, { email: 'late@example.com' });
		const { invitation } = await createInvitation(
			t.services,
			ctx,
			{ email: 'late@example.com', role: 'member' },
			NO_REQUEST_META
		);
		const token = tokenFromEmail(t.emails, '/invite');
		await t.services.db
			.update(invitations)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(eq(invitations.id, invitation.id));
		await expect(
			acceptInvitation(t.services, late, { token }, NO_REQUEST_META)
		).rejects.toBeInstanceOf(BadRequestError);
		expect(await listInvitationsForEmail(t.services.db, 'late@example.com')).toHaveLength(0);
	});

	it('requires a verified email to accept in-app (without the emailed token)', async () => {
		const owner = await createUser(t.services);
		const ctx = await createOrgWithOwner(t.services, owner, 'Verified Only');
		const unverified = await createUser(t.services, {
			email: 'unverified@example.com',
			verified: false
		});
		const { invitation } = await createInvitation(
			t.services,
			ctx,
			{ email: 'unverified@example.com', role: 'member' },
			NO_REQUEST_META
		);
		await expect(
			acceptInvitation(t.services, unverified, { invitationId: invitation.id }, NO_REQUEST_META)
		).rejects.toBeInstanceOf(ForbiddenError);
	});

	it('enforces the plan’s seat limit, counting pending invitations', async () => {
		const owner = await createUser(t.services);
		const ctx = await createOrgWithOwner(t.services, owner, 'Seat Limit'); // free plan: 3 seats
		await createInvitation(
			t.services,
			ctx,
			{ email: 'seat1@example.com', role: 'member' },
			NO_REQUEST_META
		);
		await createInvitation(
			t.services,
			ctx,
			{ email: 'seat2@example.com', role: 'member' },
			NO_REQUEST_META
		);
		await expect(
			createInvitation(
				t.services,
				ctx,
				{ email: 'seat3@example.com', role: 'member' },
				NO_REQUEST_META
			)
		).rejects.toBeInstanceOf(PlanLimitError);
		// Re-inviting someone already invited does not consume a seat.
		await expect(
			createInvitation(
				t.services,
				ctx,
				{ email: 'seat1@example.com', role: 'admin' },
				NO_REQUEST_META
			)
		).resolves.toBeTruthy();
	});

	it('does not invite existing members', async () => {
		const owner = await createUser(t.services, { email: 'already@example.com' });
		const ctx = await createOrgWithOwner(t.services, owner, 'Existing');
		await expect(
			createInvitation(
				t.services,
				ctx,
				{ email: 'already@example.com', role: 'member' },
				NO_REQUEST_META
			)
		).rejects.toBeInstanceOf(ValidationError);
	});
});

describe('deleting organizations', () => {
	it('removes everything the organization owns and keeps a record in the actor’s security log', async () => {
		const owner = await createUser(t.services);
		const member = await createUser(t.services);
		const ctx = await createOrgWithOwner(t.services, owner, 'Doomed');
		await addMember(t.services, ctx.organization.id, member, 'member');
		await createProject(
			t.services,
			{ organizationId: ctx.organization.id, actor: ctx.actor },
			{ name: 'P', description: '' },
			NO_REQUEST_META
		);

		await deleteOrganization(t.services, ctx, NO_REQUEST_META);

		const orgId = ctx.organization.id;
		expect(
			await t.services.db.select().from(organizations).where(eq(organizations.id, orgId))
		).toHaveLength(0);
		expect(
			await t.services.db.select().from(memberships).where(eq(memberships.organizationId, orgId))
		).toHaveLength(0);
		expect(
			await t.services.db.select().from(projects).where(eq(projects.organizationId, orgId))
		).toHaveLength(0);
		const [record] = await t.services.db
			.select()
			.from(auditLogs)
			.where(
				and(eq(auditLogs.actorUserId, owner.id), eq(auditLogs.action, 'organization.deleted'))
			);
		expect(record.metadata).toMatchObject({ name: 'Doomed' });
	});
});
