import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLogs } from '$lib/server/db/schema';
import { ConflictError, PlanLimitError } from '$lib/server/errors';
import { setPlanManually } from '$lib/server/services/billing';
import type { OrgContext } from '$lib/server/services/organizations';
import {
	createProject,
	deleteProject,
	listProjects,
	setProjectArchived,
	updateProject
} from '$lib/server/services/projects';
import { NO_REQUEST_META } from '$lib/server/services/types';
import { createOrgWithOwner, createUser, setupTestContext, type TestContext } from './helpers';

let t: TestContext;
let ctx: OrgContext;
const scope = () => ({ organizationId: ctx.organization.id, actor: ctx.actor });
const query = (overrides: Partial<Parameters<typeof listProjects>[2]> = {}) => ({
	page: 1,
	pageSize: 20,
	status: 'all' as const,
	sort: 'name' as const,
	q: undefined,
	...overrides
});

beforeAll(async () => {
	t = await setupTestContext();
	const owner = await createUser(t.services);
	ctx = await createOrgWithOwner(t.services, owner, 'Project Tests');
	await setPlanManually(t.services.db, ctx.organization.id, 'pro');
});
afterAll(async () => {
	await t.close();
});

describe('project lifecycle', () => {
	it('creates, updates, archives, restores and deletes with an audit trail', async () => {
		const project = await createProject(
			t.services,
			scope(),
			{ name: 'Lifecycle', description: 'first' },
			NO_REQUEST_META
		);
		const updated = await updateProject(
			t.services,
			scope(),
			project.id,
			{ name: 'Lifecycle 2', version: 1 },
			NO_REQUEST_META
		);
		expect(updated).toMatchObject({ name: 'Lifecycle 2', description: 'first', version: 2 });

		const archived = await setProjectArchived(
			t.services,
			scope(),
			project.id,
			true,
			NO_REQUEST_META
		);
		expect(archived.status).toBe('archived');
		expect(archived.archivedAt).not.toBeNull();
		const restored = await setProjectArchived(
			t.services,
			scope(),
			project.id,
			false,
			NO_REQUEST_META
		);
		expect(restored).toMatchObject({ status: 'active', archivedAt: null });

		await deleteProject(t.services, scope(), project.id, NO_REQUEST_META);
		const actions = (
			await t.services.db
				.select({ action: auditLogs.action })
				.from(auditLogs)
				.where(and(eq(auditLogs.resourceType, 'project'), eq(auditLogs.resourceId, project.id)))
		).map((row) => row.action);
		expect(actions.sort()).toEqual(
			[
				'project.archived',
				'project.created',
				'project.deleted',
				'project.restored',
				'project.updated'
			].sort()
		);
	});

	it('rejects stale edits (optimistic concurrency)', async () => {
		const project = await createProject(
			t.services,
			scope(),
			{ name: 'Concurrent', description: '' },
			NO_REQUEST_META
		);
		await updateProject(
			t.services,
			scope(),
			project.id,
			{ description: 'saved first', version: 1 },
			NO_REQUEST_META
		);
		await expect(
			updateProject(
				t.services,
				scope(),
				project.id,
				{ description: 'stale save', version: 1 },
				NO_REQUEST_META
			)
		).rejects.toBeInstanceOf(ConflictError);
	});

	it('keeps archived projects read-only', async () => {
		const project = await createProject(
			t.services,
			scope(),
			{ name: 'Frozen', description: '' },
			NO_REQUEST_META
		);
		await setProjectArchived(t.services, scope(), project.id, true, NO_REQUEST_META);
		await expect(
			updateProject(t.services, scope(), project.id, { name: 'Thawed' }, NO_REQUEST_META)
		).rejects.toBeInstanceOf(ConflictError);
	});

	it('rolls back the change when the audit write fails (same transaction)', async () => {
		const before = await listProjects(t.services.db, ctx.organization.id, query());
		const invalidScope = {
			organizationId: ctx.organization.id,
			actor: {
				type: 'user' as const,
				userId: '00000000-0000-0000-0000-000000000000',
				label: 'ghost'
			}
		};
		// The audit row references a user that does not exist → FK violation → the project insert is rolled back too.
		await expect(
			createProject(
				t.services,
				invalidScope,
				{ name: 'Should not exist', description: '' },
				NO_REQUEST_META
			)
		).rejects.toThrow();
		const after = await listProjects(t.services.db, ctx.organization.id, query());
		expect(after.total).toBe(before.total);
	});
});

describe('listing', () => {
	beforeAll(async () => {
		for (const name of ['Search 100% match', 'Search under_score', 'Search plain', 'Zeta']) {
			await createProject(t.services, scope(), { name, description: '' }, NO_REQUEST_META);
		}
	});

	it('matches LIKE wildcards literally', async () => {
		expect(
			(await listProjects(t.services.db, ctx.organization.id, query({ q: '100%' }))).items.map(
				(p) => p.name
			)
		).toEqual(['Search 100% match']);
		expect(
			(await listProjects(t.services.db, ctx.organization.id, query({ q: 'under_' }))).items.map(
				(p) => p.name
			)
		).toEqual(['Search under_score']);
		expect((await listProjects(t.services.db, ctx.organization.id, query({ q: '%' }))).total).toBe(
			1
		);
	});

	it('paginates with stable totals', async () => {
		const all = await listProjects(
			t.services.db,
			ctx.organization.id,
			query({ q: 'Search', pageSize: 2 })
		);
		expect(all).toMatchObject({ total: 3, pageCount: 2, pageSize: 2 });
		const page2 = await listProjects(
			t.services.db,
			ctx.organization.id,
			query({ q: 'Search', pageSize: 2, page: 2 })
		);
		expect(page2.items).toHaveLength(1);
		expect(page2.items[0].id).not.toBe(all.items[0].id);
	});

	it('filters by status', async () => {
		const active = await listProjects(
			t.services.db,
			ctx.organization.id,
			query({ status: 'active' })
		);
		expect(active.items.every((p) => p.status === 'active')).toBe(true);
	});
});

describe('plan limits', () => {
	it('enforces the free plan’s active project limit and frees a slot on archive', async () => {
		const owner = await createUser(t.services);
		const freeCtx = await createOrgWithOwner(t.services, owner, 'Free Plan');
		const freeScope = { organizationId: freeCtx.organization.id, actor: freeCtx.actor };
		const created = [];
		for (let i = 0; i < 3; i++) {
			created.push(
				await createProject(
					t.services,
					freeScope,
					{ name: `P${i}`, description: '' },
					NO_REQUEST_META
				)
			);
		}
		await expect(
			createProject(
				t.services,
				freeScope,
				{ name: 'One too many', description: '' },
				NO_REQUEST_META
			)
		).rejects.toBeInstanceOf(PlanLimitError);

		await setProjectArchived(t.services, freeScope, created[0].id, true, NO_REQUEST_META);
		await createProject(
			t.services,
			freeScope,
			{ name: 'Fits now', description: '' },
			NO_REQUEST_META
		);
		// Restoring would exceed the limit again.
		await expect(
			setProjectArchived(t.services, freeScope, created[0].id, false, NO_REQUEST_META)
		).rejects.toBeInstanceOf(PlanLimitError);
	});

	it('cannot be bypassed with concurrent requests', async () => {
		const owner = await createUser(t.services);
		const raceCtx = await createOrgWithOwner(t.services, owner, 'Limit Race');
		const raceScope = { organizationId: raceCtx.organization.id, actor: raceCtx.actor };
		const results = await Promise.allSettled(
			Array.from({ length: 6 }, (_, i) =>
				createProject(
					t.services,
					raceScope,
					{ name: `Race ${i}`, description: '' },
					NO_REQUEST_META
				)
			)
		);
		expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
		expect((await listProjects(t.services.db, raceCtx.organization.id, query())).total).toBe(3);
	});

	it('does not enforce limits when the billing feature is disabled', async () => {
		const unlimited = await setupTestContext({ env: { FEATURE_BILLING: 'false' } });
		try {
			const owner = await createUser(unlimited.services);
			const c = await createOrgWithOwner(unlimited.services, owner, 'No Billing');
			for (let i = 0; i < 5; i++) {
				await createProject(
					unlimited.services,
					{ organizationId: c.organization.id, actor: c.actor },
					{ name: `N${i}`, description: '' },
					NO_REQUEST_META
				);
			}
			expect((await listProjects(unlimited.services.db, c.organization.id, query())).total).toBe(5);
		} finally {
			await unlimited.close();
		}
	});
});
