import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { projectItem, projectsCollection } from '$lib/server/api/v1/projects';
import { apiKeys, invitations, notifications, projects } from '$lib/server/db/schema';
import { NotFoundError } from '$lib/server/errors';
import { createApiKey, revokeApiKey } from '$lib/server/services/api-keys';
import { listAuditLogs } from '$lib/server/services/audit';
import { exportOrganizationData } from '$lib/server/services/account';
import { getDashboard } from '$lib/server/services/dashboard';
import {
	acceptInvitation,
	createInvitation,
	declineInvitation,
	resendInvitation,
	revokeInvitation
} from '$lib/server/services/invitations';
import { listNotifications, markNotificationRead } from '$lib/server/services/notifications';
import {
	changeMemberRole,
	findMembershipBySlug,
	listMembers,
	removeMember,
	type OrgContext
} from '$lib/server/services/organizations';
import {
	createProject,
	deleteProject,
	getProject,
	listProjects,
	projectHistory,
	setProjectArchived,
	updateProject,
	type Project
} from '$lib/server/services/projects';
import { searchOrganization } from '$lib/server/services/search';
import { NO_REQUEST_META } from '$lib/server/services/types';
import type { SessionUser } from '$lib/server/auth/sessions';
import {
	addMember,
	callApi,
	createOrgWithOwner,
	createUser,
	setupTestContext,
	type TestContext
} from './helpers';

/**
 * Tenant isolation: a user (or API key) of organization A must never read or change
 * organization B's data by supplying B's ids. Every attempt below uses a *valid* id that
 * belongs to B, from inside A's context — and must behave exactly like a non-existent id.
 */
let t: TestContext;
let alice: SessionUser; // owner of A
let bob: SessionUser; // owner of B
let bobMember: SessionUser; // member of B only
let ctxA: OrgContext;
let ctxB: OrgContext;
let projectB: Project;
let bobMemberMembershipId: string;
let invitationBId: string;
let keyA: string;
let keyBId: string;

beforeAll(async () => {
	t = await setupTestContext();
	const s = t.services;
	alice = await createUser(s, { email: 'alice@a.example.com', name: 'Alice' });
	bob = await createUser(s, { email: 'bob@b.example.com', name: 'Bob' });
	bobMember = await createUser(s, { email: 'bob.member@b.example.com', name: 'Bob Member' });

	ctxA = await createOrgWithOwner(s, alice, 'Org A');
	ctxB = await createOrgWithOwner(s, bob, 'Org B');
	bobMemberMembershipId = await addMember(s, ctxB.organization.id, bobMember, 'member');

	await createProject(
		s,
		{ organizationId: ctxA.organization.id, actor: ctxA.actor },
		{ name: 'Alpha plan', description: '' },
		NO_REQUEST_META
	);
	projectB = await createProject(
		s,
		{ organizationId: ctxB.organization.id, actor: ctxB.actor },
		{ name: 'Secret Bravo project', description: 'confidential' },
		NO_REQUEST_META
	);
	invitationBId = (
		await createInvitation(
			s,
			ctxB,
			{ email: 'invitee@b.example.com', role: 'member' },
			NO_REQUEST_META
		)
	).invitation.id;

	keyA = (
		await createApiKey(
			s,
			ctxA,
			{ name: 'A key', scopes: ['projects:read', 'projects:write'], expiresInDays: null },
			NO_REQUEST_META
		)
	).secret;
	keyBId = (
		await createApiKey(
			s,
			ctxB,
			{ name: 'B key', scopes: ['projects:read'], expiresInDays: null },
			NO_REQUEST_META
		)
	).apiKey.id;
});

afterAll(async () => {
	await t.close();
});

async function projectBUnchanged() {
	const [row] = await t.services.db.select().from(projects).where(eq(projects.id, projectB.id));
	expect(row).toMatchObject({ name: 'Secret Bravo project', status: 'active', version: 1 });
}

describe('organization membership', () => {
	it('does not resolve an organization the user is not a member of', async () => {
		expect(await findMembershipBySlug(t.services.db, alice.id, ctxB.organization.slug)).toBeNull();
		expect(
			await findMembershipBySlug(t.services.db, alice.id, ctxA.organization.slug)
		).not.toBeNull();
	});

	it('lists only the organization’s own members', async () => {
		const members = await listMembers(t.services.db, ctxA.organization.id);
		expect(members.map((m) => m.email)).toEqual(['alice@a.example.com']);
	});
});

describe('projects', () => {
	it('never lists or searches another organization’s projects', async () => {
		const list = await listProjects(t.services.db, ctxA.organization.id, {
			page: 1,
			pageSize: 100,
			status: 'all',
			sort: 'name',
			q: undefined
		});
		expect(list.items.map((p) => p.name)).toEqual(['Alpha plan']);
		const search = await searchOrganization(t.services.db, ctxA.organization.id, 'Bravo', {
			includeMembers: true
		});
		expect(search).toEqual({ projects: [], members: [] });
	});

	it('treats another organization’s project id as not found for every operation', async () => {
		const scope = { organizationId: ctxA.organization.id, actor: ctxA.actor };
		await expect(
			getProject(t.services.db, ctxA.organization.id, projectB.id)
		).rejects.toBeInstanceOf(NotFoundError);
		await expect(
			updateProject(t.services, scope, projectB.id, { name: 'pwned' }, NO_REQUEST_META)
		).rejects.toBeInstanceOf(NotFoundError);
		await expect(
			setProjectArchived(t.services, scope, projectB.id, true, NO_REQUEST_META)
		).rejects.toBeInstanceOf(NotFoundError);
		await expect(
			deleteProject(t.services, scope, projectB.id, NO_REQUEST_META)
		).rejects.toBeInstanceOf(NotFoundError);
		await projectBUnchanged();
	});
});

describe('members and invitations', () => {
	it('cannot change roles of, or remove, members of another organization', async () => {
		await expect(
			changeMemberRole(
				t.services,
				ctxA,
				{ membershipId: bobMemberMembershipId, role: 'admin' },
				NO_REQUEST_META
			)
		).rejects.toBeInstanceOf(NotFoundError);
		await expect(
			removeMember(t.services, ctxA, bobMemberMembershipId, NO_REQUEST_META)
		).rejects.toBeInstanceOf(NotFoundError);
		const membersB = await listMembers(t.services.db, ctxB.organization.id);
		expect(membersB.find((m) => m.membershipId === bobMemberMembershipId)?.role).toBe('member');
	});

	it('cannot resend or revoke another organization’s invitations', async () => {
		await expect(
			resendInvitation(t.services, ctxA, invitationBId, NO_REQUEST_META)
		).rejects.toBeInstanceOf(NotFoundError);
		await expect(
			revokeInvitation(t.services, ctxA, invitationBId, NO_REQUEST_META)
		).rejects.toBeInstanceOf(NotFoundError);
	});
});

describe('API keys', () => {
	it('cannot revoke another organization’s key', async () => {
		await expect(revokeApiKey(t.services, ctxA, keyBId, NO_REQUEST_META)).rejects.toBeInstanceOf(
			NotFoundError
		);
		const [keyB] = await t.services.db.select().from(apiKeys).where(eq(apiKeys.id, keyBId));
		expect(keyB.revokedAt).toBeNull();
	});

	it('an API key of A cannot read, change or delete B’s project through the API', async () => {
		const item = projectItem(() => t.services);
		const params = { id: projectB.id };
		const path = `/api/v1/projects/${projectB.id}`;

		expect((await callApi(item.GET, { path, key: keyA, params })).status).toBe(404);
		expect(
			(
				await callApi(item.PATCH, {
					method: 'PATCH',
					path,
					key: keyA,
					params,
					body: { name: 'pwned' }
				})
			).status
		).toBe(404);
		expect(
			(
				await callApi(item.PATCH, {
					method: 'PATCH',
					path,
					key: keyA,
					params,
					body: { status: 'archived' }
				})
			).status
		).toBe(404);
		expect((await callApi(item.DELETE, { method: 'DELETE', path, key: keyA, params })).status).toBe(
			404
		);
		await projectBUnchanged();
	});

	it('the API list only returns the key’s own organization', async () => {
		const response = await callApi(projectsCollection(() => t.services).GET, {
			path: '/api/v1/projects?status=all',
			key: keyA
		});
		expect(response.status).toBe(200);
		expect((response.body?.data as { name: string }[]).map((p) => p.name)).toEqual(['Alpha plan']);
	});

	it('cannot inject an organization id when creating through the API', async () => {
		const response = await callApi(projectsCollection(() => t.services).POST, {
			method: 'POST',
			path: '/api/v1/projects',
			key: keyA,
			body: { name: 'Injected', organizationId: ctxB.organization.id }
		});
		expect(response.status).toBe(422);
		const inB = await listProjects(t.services.db, ctxB.organization.id, {
			page: 1,
			pageSize: 100,
			status: 'all',
			sort: 'name',
			q: 'Injected'
		});
		expect(inB.total).toBe(0);
	});
});

describe('audit logs and notifications', () => {
	it('keeps audit logs per organization', async () => {
		const logA = await listAuditLogs(t.services.db, {
			organizationId: ctxA.organization.id,
			page: 1,
			pageSize: 100
		});
		expect(logA.items.length).toBeGreaterThan(0);
		expect(logA.items.every((entry) => entry.organizationId === ctxA.organization.id)).toBe(true);
		expect(JSON.stringify(logA.items)).not.toContain('Bravo');
	});

	it('cannot mark another user’s notification as read', async () => {
		const [notification] = await t.services.db
			.insert(notifications)
			.values({ userId: bob.id, category: 'membership', type: 'test', title: 'For Bob' })
			.returning();
		expect(await markNotificationRead(t.services.db, alice.id, notification.id)).toBe(false);
		const [row] = await t.services.db
			.select()
			.from(notifications)
			.where(eq(notifications.id, notification.id));
		expect(row.readAt).toBeNull();
	});
});

describe('invitations addressed to someone else', () => {
	let otherInvitationId: string;

	beforeAll(async () => {
		// Organization D invites carol; alice (who belongs to A only) learns the invitation id.
		const dave = await createUser(t.services, { email: 'dave@d.example.com', name: 'Dave' });
		const ctxD = await createOrgWithOwner(t.services, dave, 'Org D');
		otherInvitationId = (
			await createInvitation(
				t.services,
				ctxD,
				{ email: 'carol@c.example.com', role: 'admin' },
				NO_REQUEST_META
			)
		).invitation.id;
	});

	it('cannot be accepted by id, and the error does not reveal who was invited', async () => {
		const attempt = acceptInvitation(
			t.services,
			alice,
			{ invitationId: otherInvitationId },
			NO_REQUEST_META
		);
		await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
		await expect(attempt).rejects.not.toThrow(/carol/);
		const [row] = await t.services.db
			.select()
			.from(invitations)
			.where(eq(invitations.id, otherInvitationId));
		expect(row).toBeDefined();
	});

	it('cannot be declined (deleted) by id', async () => {
		await expect(
			declineInvitation(t.services, alice, otherInvitationId, NO_REQUEST_META)
		).rejects.toBeInstanceOf(NotFoundError);
		const [row] = await t.services.db
			.select()
			.from(invitations)
			.where(eq(invitations.id, otherInvitationId));
		expect(row).toBeDefined();
	});
});

describe('derived data never crosses tenants', () => {
	it('project history is scoped to the organization', async () => {
		expect(await projectHistory(t.services.db, ctxA.organization.id, projectB.id)).toEqual([]);
		expect(
			(await projectHistory(t.services.db, ctxB.organization.id, projectB.id)).length
		).toBeGreaterThan(0);
	});

	it('the audit log actor filter cannot pull entries of another organization', async () => {
		const entries = await listAuditLogs(t.services.db, {
			organizationId: ctxA.organization.id,
			actorUserId: bob.id,
			page: 1,
			pageSize: 100
		});
		expect(entries.total).toBe(0);
	});

	it('the dashboard only counts and lists the organization’s own data', async () => {
		const dashboard = await getDashboard(t.services, ctxA);
		const text = JSON.stringify(dashboard);
		expect(text).not.toContain('Bravo');
		expect(text).not.toContain('b.example.com');
		expect(dashboard.counts.members).toBe(1);
	});

	it('an organization export contains nothing from other organizations', async () => {
		const exported = await exportOrganizationData(
			t.services,
			{ organizationId: ctxA.organization.id, actor: alice },
			NO_REQUEST_META
		);
		const text = JSON.stringify(exported);
		expect(text).not.toContain('Bravo');
		expect(text).not.toContain('b.example.com');
		expect(text).not.toContain(ctxB.organization.id);
		expect(text).not.toContain('keyHash');
	});

	it('a user’s notification list never includes another user’s notifications', async () => {
		await t.services.db
			.insert(notifications)
			.values({ userId: bob.id, category: 'membership', type: 'test', title: 'Only for Bob' });
		const list = await listNotifications(t.services.db, alice.id, {
			filter: 'all',
			page: 1,
			pageSize: 100
		});
		expect(list.items.every((n) => n.userId === alice.id)).toBe(true);
		expect(JSON.stringify(list.items)).not.toContain('Only for Bob');
	});
});
