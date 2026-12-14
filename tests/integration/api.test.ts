import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { meEndpoint, projectItem, projectsCollection } from '$lib/server/api/v1/projects';
import { apiKeys, auditLogs } from '$lib/server/db/schema';
import { createMemoryStore, createRateLimiter, RATE_LIMITS } from '$lib/server/rate-limit';
import { authenticateApiKey, createApiKey, revokeApiKey } from '$lib/server/services/api-keys';
import { setPlanManually } from '$lib/server/services/billing';
import type { OrgContext } from '$lib/server/services/organizations';
import { NO_REQUEST_META } from '$lib/server/services/types';
import { sha256Hex } from '$lib/server/crypto';
import {
	callApi,
	createOrgWithOwner,
	createUser,
	setupTestContext,
	type TestContext
} from './helpers';

let t: TestContext;
let ctx: OrgContext;
let fullKey: string;
let readOnlyKey: string;
const resolve = () => t.services;

beforeAll(async () => {
	t = await setupTestContext();
	const owner = await createUser(t.services);
	ctx = await createOrgWithOwner(t.services, owner, 'API Org');
	await setPlanManually(t.services.db, ctx.organization.id, 'pro');
	fullKey = (
		await createApiKey(
			t.services,
			ctx,
			{ name: 'Full', scopes: ['projects:read', 'projects:write'], expiresInDays: 30 },
			NO_REQUEST_META
		)
	).secret;
	readOnlyKey = (
		await createApiKey(
			t.services,
			ctx,
			{ name: 'Read only', scopes: ['projects:read'], expiresInDays: null },
			NO_REQUEST_META
		)
	).secret;
});
afterAll(async () => {
	await t.close();
});

describe('API keys', () => {
	it('stores only a hash and a short display prefix', async () => {
		const rows = await t.services.db
			.select()
			.from(apiKeys)
			.where(eq(apiKeys.organizationId, ctx.organization.id));
		for (const row of rows) {
			expect(row.keyHash).toMatch(/^[0-9a-f]{64}$/);
			expect([fullKey, readOnlyKey]).not.toContain(row.keyHash);
			expect(row.keyPrefix).toMatch(/^sfk_.{8}$/);
		}
		expect(rows.map((r) => r.keyHash)).toContain(sha256Hex(fullKey));
	});

	it('rejects revoked and expired keys', async () => {
		const { apiKey, secret } = await createApiKey(
			t.services,
			ctx,
			{ name: 'Temp', scopes: ['projects:read'], expiresInDays: 1 },
			NO_REQUEST_META
		);
		expect(await authenticateApiKey(t.services.db, secret)).not.toBeNull();
		await t.services.db
			.update(apiKeys)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(eq(apiKeys.id, apiKey.id));
		expect(await authenticateApiKey(t.services.db, secret)).toBeNull();

		const second = await createApiKey(
			t.services,
			ctx,
			{ name: 'Revoke me', scopes: ['projects:read'], expiresInDays: null },
			NO_REQUEST_META
		);
		await revokeApiKey(t.services, ctx, second.apiKey.id, NO_REQUEST_META);
		expect(await authenticateApiKey(t.services.db, second.secret)).toBeNull();
		const response = await callApi(meEndpoint(resolve), { path: '/api/v1/me', key: second.secret });
		expect(response.status).toBe(401);
	});

	it('audits key creation without the secret', async () => {
		const entries = await t.services.db
			.select()
			.from(auditLogs)
			.where(eq(auditLogs.action, 'api_key.created'));
		expect(entries.length).toBeGreaterThan(0);
		expect(JSON.stringify(entries)).not.toContain(fullKey);
	});
});

describe('/api/v1 authentication and authorization', () => {
	it('requires a bearer key', async () => {
		const response = await callApi(meEndpoint(resolve), { path: '/api/v1/me' });
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toBe('Bearer');
		expect(response.body).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
	});

	it('identifies the key and its organization', async () => {
		const response = await callApi(meEndpoint(resolve), { path: '/api/v1/me', key: fullKey });
		expect(response.status).toBe(200);
		expect(response.body).toMatchObject({
			data: { organization: { id: ctx.organization.id }, apiKey: { name: 'Full' } }
		});
	});

	it('enforces scopes', async () => {
		const response = await callApi(projectsCollection(resolve).POST, {
			method: 'POST',
			path: '/api/v1/projects',
			key: readOnlyKey,
			body: { name: 'Nope' }
		});
		expect(response.status).toBe(403);
		expect(response.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
	});

	it('returns 404 for every route when the API feature is disabled', async () => {
		const disabled = await setupTestContext({ env: { FEATURE_API_KEYS: 'false' } });
		try {
			const response = await callApi(
				meEndpoint(() => disabled.services),
				{ path: '/api/v1/me', key: fullKey }
			);
			expect(response.status).toBe(404);
		} finally {
			await disabled.close();
		}
	});
});

describe('/api/v1/projects', () => {
	it('supports the full CRUD cycle with consistent envelopes', async () => {
		const collection = projectsCollection(resolve);
		const item = projectItem(resolve);

		const created = await callApi(collection.POST, {
			method: 'POST',
			path: '/api/v1/projects',
			key: fullKey,
			body: { name: 'From the API', description: 'created by test' }
		});
		expect(created.status).toBe(201);
		const project = (created.body as { data: { id: string; version: number } }).data;

		const listed = await callApi(collection.GET, {
			path: '/api/v1/projects?q=From%20the',
			key: fullKey
		});
		expect(listed.status).toBe(200);
		expect(listed.body).toMatchObject({ data: [{ id: project.id }], meta: { total: 1, page: 1 } });

		const params = { id: project.id };
		const path = `/api/v1/projects/${project.id}`;
		const patched = await callApi(item.PATCH, {
			method: 'PATCH',
			path,
			key: fullKey,
			params,
			body: { name: 'Renamed', version: 1 }
		});
		expect(patched.body).toMatchObject({ data: { name: 'Renamed', version: 2 } });

		const stale = await callApi(item.PATCH, {
			method: 'PATCH',
			path,
			key: fullKey,
			params,
			body: { name: 'Again', version: 1 }
		});
		expect(stale.status).toBe(409);

		const archived = await callApi(item.PATCH, {
			method: 'PATCH',
			path,
			key: fullKey,
			params,
			body: { status: 'archived' }
		});
		expect(archived.body).toMatchObject({ data: { status: 'archived' } });

		const deleted = await callApi(item.DELETE, { method: 'DELETE', path, key: fullKey, params });
		expect(deleted.status).toBe(204);
		expect((await callApi(item.GET, { path, key: fullKey, params })).status).toBe(404);

		const [audit] = await t.services.db
			.select()
			.from(auditLogs)
			.where(eq(auditLogs.resourceId, project.id));
		expect(audit.actorType).toBe('api_key');
	});

	it('applies status and field changes with one version check, all or nothing', async () => {
		const item = projectItem(resolve);
		const created = await callApi(projectsCollection(resolve).POST, {
			method: 'POST',
			path: '/api/v1/projects',
			key: fullKey,
			body: { name: 'Versioned' }
		});
		const id = (created.body as { data: { id: string } }).data.id;
		const call = (body: unknown) =>
			callApi(item.PATCH, {
				method: 'PATCH',
				path: `/api/v1/projects/${id}`,
				key: fullKey,
				params: { id },
				body
			});

		const archived = await call({ status: 'archived', version: 1 });
		expect(archived.body).toMatchObject({ data: { status: 'archived', version: 2 } });

		// A stale version must not partially apply the restore.
		expect((await call({ status: 'active', name: 'Stale', version: 1 })).status).toBe(409);
		expect(
			(await callApi(item.GET, { path: `/x/${id}`, key: fullKey, params: { id } })).body
		).toMatchObject({ data: { status: 'archived', name: 'Versioned', version: 2 } });

		// The current version restores and renames in one request.
		const restored = await call({ status: 'active', name: 'Restored', version: 2 });
		expect(restored.status).toBe(200);
		expect(restored.body).toMatchObject({ data: { status: 'active', name: 'Restored' } });
	});

	it('validates input and reports field errors', async () => {
		const response = await callApi(projectsCollection(resolve).POST, {
			method: 'POST',
			path: '/api/v1/projects',
			key: fullKey,
			body: { name: '' }
		});
		expect(response.status).toBe(422);
		expect(response.body).toMatchObject({
			error: { code: 'VALIDATION_FAILED', details: { fieldErrors: { name: expect.any(Array) } } }
		});
	});

	it('rejects malformed JSON and wrong content types', async () => {
		const post = projectsCollection(resolve).POST;
		expect(
			(
				await callApi(post, {
					method: 'POST',
					path: '/api/v1/projects',
					key: fullKey,
					body: '{"name":'
				})
			).status
		).toBe(400);
		expect(
			(
				await callApi(post, {
					method: 'POST',
					path: '/api/v1/projects',
					key: fullKey,
					body: 'name=x',
					headers: { 'content-type': 'text/plain' }
				})
			).status
		).toBe(415);
	});

	it('does not leak internal errors', async () => {
		const response = await callApi(projectItem(resolve).GET, {
			path: '/api/v1/projects/not-a-uuid',
			key: fullKey,
			params: { id: 'not-a-uuid' }
		});
		expect(response.status).toBe(404);
		expect(JSON.stringify(response.body)).not.toMatch(/stack|select|postgres/i);
	});
});

describe('rate limiting', () => {
	it('limits requests per key and returns standard headers', async () => {
		const limiter = createRateLimiter(createMemoryStore());
		const limited = await setupTestContext({ rateLimiter: limiter });
		try {
			const owner = await createUser(limited.services);
			const c = await createOrgWithOwner(limited.services, owner, 'Limited');
			const { apiKey, secret } = await createApiKey(
				limited.services,
				c,
				{ name: 'k', scopes: ['projects:read'], expiresInDays: null },
				NO_REQUEST_META
			);
			// Use up the window except for one request.
			for (let i = 0; i < RATE_LIMITS.api.limit - 1; i++)
				await limiter.consume(RATE_LIMITS.api, apiKey.id);

			const me = meEndpoint(() => limited.services);
			const last = await callApi(me, { path: '/api/v1/me', key: secret });
			expect(last.status).toBe(200);
			expect(last.headers.get('x-ratelimit-remaining')).toBe('0');

			const blocked = await callApi(me, { path: '/api/v1/me', key: secret });
			expect(blocked.status).toBe(429);
			expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
		} finally {
			await limited.close();
		}
	});

	it('slows down key guessing per IP', async () => {
		const guessing = await setupTestContext();
		try {
			const me = meEndpoint(() => guessing.services);
			let last = 0;
			for (let i = 0; i <= RATE_LIMITS.apiUnauthenticated.limit; i++) {
				last = (await callApi(me, { path: '/api/v1/me', key: `sfk_${'x'.repeat(43)}` })).status;
			}
			expect(last).toBe(429);
		} finally {
			await guessing.close();
		}
	});
});
