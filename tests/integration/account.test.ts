import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLogs, organizations, users } from '$lib/server/db/schema';
import { ConflictError, ValidationError } from '$lib/server/errors';
import {
	accountDeletionPreview,
	deleteAccount,
	exportOrganizationData,
	exportUserData
} from '$lib/server/services/account';
import { createApiKey } from '$lib/server/services/api-keys';
import { loginUser } from '$lib/server/services/auth';
import { changeMemberRole } from '$lib/server/services/organizations';
import { createProject } from '$lib/server/services/projects';
import { NO_REQUEST_META } from '$lib/server/services/types';
import {
	addMember,
	createOrgWithOwner,
	createUser,
	setupTestContext,
	TEST_PASSWORD,
	type TestContext
} from './helpers';

let t: TestContext;
beforeAll(async () => {
	t = await setupTestContext();
});
afterAll(async () => {
	await t.close();
});

describe('account deletion', () => {
	it('refuses while the user is the only owner of a shared organization', async () => {
		const owner = await createUser(t.services);
		const colleague = await createUser(t.services);
		const shared = await createOrgWithOwner(t.services, owner, 'Shared');
		const colleagueMembership = await addMember(
			t.services,
			shared.organization.id,
			colleague,
			'member'
		);

		const preview = await accountDeletionPreview(t.services.db, owner.id);
		expect(preview.blocking.map((o) => o.name)).toEqual(['Shared']);
		await expect(
			deleteAccount(t.services, owner, { password: TEST_PASSWORD }, NO_REQUEST_META)
		).rejects.toBeInstanceOf(ConflictError);

		// After promoting someone else, the owner can leave by deleting their account.
		await changeMemberRole(
			t.services,
			shared,
			{ membershipId: colleagueMembership, role: 'owner' },
			NO_REQUEST_META
		);
		const result = await deleteAccount(
			t.services,
			owner,
			{ password: TEST_PASSWORD },
			NO_REQUEST_META
		);
		expect(result.left.map((o) => o.name)).toEqual(['Shared']);
		expect(
			await t.services.db
				.select()
				.from(organizations)
				.where(eq(organizations.id, shared.organization.id))
		).toHaveLength(1);
	});

	it('requires the password', async () => {
		const user = await createUser(t.services);
		await expect(
			deleteAccount(t.services, user, { password: 'wrong-password' }, NO_REQUEST_META)
		).rejects.toBeInstanceOf(ValidationError);
	});

	it('deletes solo organizations, the personal security log, and anonymizes shared audit entries', async () => {
		const user = await createUser(t.services, {
			email: 'leaving@example.com',
			name: 'Leaving User'
		});
		const solo = await createOrgWithOwner(t.services, user, 'Solo');
		const owner = await createUser(t.services);
		const shared = await createOrgWithOwner(t.services, owner, 'Team');
		await addMember(t.services, shared.organization.id, user, 'member');
		const { orgContext } = await import('./helpers');
		const memberCtx = await orgContext(t.services, shared.organization.slug, user);
		await createProject(
			t.services,
			{ organizationId: shared.organization.id, actor: memberCtx.actor },
			{ name: 'Their work', description: '' },
			NO_REQUEST_META
		);
		await loginUser(
			t.services,
			{ email: 'leaving@example.com', password: TEST_PASSWORD },
			{ ip: '198.51.100.9', userAgent: 'test' }
		);

		const result = await deleteAccount(
			t.services,
			user,
			{ password: TEST_PASSWORD },
			{ ip: '198.51.100.9', userAgent: 'test' }
		);
		expect(result.deleted.map((o) => o.name)).toEqual(['Solo']);

		expect(await t.services.db.select().from(users).where(eq(users.id, user.id))).toHaveLength(0);
		expect(
			await t.services.db
				.select()
				.from(organizations)
				.where(eq(organizations.id, solo.organization.id))
		).toHaveLength(0);

		const personal = await t.services.db
			.select()
			.from(auditLogs)
			.where(
				and(isNull(auditLogs.organizationId), eq(auditLogs.actorLabel, 'leaving@example.com'))
			);
		expect(personal).toHaveLength(0);

		const teamLog = await t.services.db
			.select()
			.from(auditLogs)
			.where(eq(auditLogs.organizationId, shared.organization.id));
		const theirEntries = teamLog.filter(
			(e) => e.action === 'project.created' || e.action === 'member.left'
		);
		expect(theirEntries.length).toBeGreaterThan(0);
		for (const entry of theirEntries) {
			expect(entry.actorLabel).toBe('Deleted user');
			expect(entry.ipAddress).toBeNull();
		}
	});
});

describe('data export', () => {
	it('exports a user’s data without secrets', async () => {
		const user = await createUser(t.services, { email: 'export@example.com' });
		await createOrgWithOwner(t.services, user, 'Export Org');
		const data = await exportUserData(t.services, user, NO_REQUEST_META);
		expect(data.format).toBe('saasforge.user-export.v1');
		expect(data.profile.email).toBe('export@example.com');
		expect(data.memberships).toHaveLength(1);
		expect(JSON.stringify(data)).not.toMatch(/passwordHash|scrypt\$/);
	});

	it('exports an organization without API key hashes', async () => {
		const owner = await createUser(t.services);
		const ctx = await createOrgWithOwner(t.services, owner, 'Org Export');
		const { secret } = await createApiKey(
			t.services,
			ctx,
			{ name: 'k', scopes: ['projects:read'], expiresInDays: null },
			NO_REQUEST_META
		);
		const data = await exportOrganizationData(
			t.services,
			{ organizationId: ctx.organization.id, actor: owner },
			NO_REQUEST_META
		);
		expect(data.members).toHaveLength(1);
		expect(data.apiKeys).toHaveLength(1);
		const json = JSON.stringify(data);
		expect(json).not.toContain('keyHash');
		expect(json).not.toContain(secret);
		expect(data.auditLog.entries.some((e) => e.action === 'api_key.created')).toBe(true);
	});
});
