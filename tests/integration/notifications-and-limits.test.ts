import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { notifications } from '$lib/server/db/schema';
import { createPostgresStore, createRateLimiter } from '$lib/server/rate-limit';
import {
	countUnread,
	getPreferences,
	markAllNotificationsRead,
	notifyUser,
	updatePreferences
} from '$lib/server/services/notifications';
import { runCleanup } from '$lib/server/services/maintenance';
import { createUser, setupTestContext, type TestContext } from './helpers';

let t: TestContext;
beforeAll(async () => {
	t = await setupTestContext();
});
afterAll(async () => {
	await t.close();
});

describe('notifications', () => {
	it('delivers in-app and email according to category defaults', async () => {
		const user = await createUser(t.services, { email: 'notify@example.com' });
		const before = t.emails.length;
		await notifyUser(t.services, user.id, {
			category: 'membership',
			type: 'test',
			title: 'Hello',
			link: '/app'
		});
		expect(await countUnread(t.services.db, user.id)).toBe(1);
		expect(t.emails.length).toBe(before + 1);
		expect(t.emails.at(-1)?.text).toContain('http://localhost:5173/app');
	});

	it('respects preferences', async () => {
		const user = await createUser(t.services);
		const preferences = await getPreferences(t.services.db, user.id);
		await updatePreferences(t.services.db, user.id, {
			...preferences,
			membership: { inApp: false, email: false }
		});
		const before = t.emails.length;
		await notifyUser(t.services, user.id, { category: 'membership', type: 'test', title: 'Muted' });
		expect(await countUnread(t.services.db, user.id)).toBe(0);
		expect(t.emails.length).toBe(before);
	});

	it('never emails unverified addresses', async () => {
		const user = await createUser(t.services, { verified: false });
		const before = t.emails.length;
		await notifyUser(t.services, user.id, {
			category: 'security',
			type: 'test',
			title: 'Security'
		});
		expect(t.emails.length).toBe(before);
		expect(await countUnread(t.services.db, user.id)).toBe(1);
	});

	it('drops external links (only internal paths are allowed)', async () => {
		const user = await createUser(t.services);
		await notifyUser(t.services, user.id, {
			category: 'projects',
			type: 'test',
			title: 'Phish',
			link: 'https://evil.example'
		});
		const [row] = await t.services.db
			.select()
			.from(notifications)
			.where(eq(notifications.userId, user.id));
		expect(row.link).toBeNull();
	});

	it('marks everything as read', async () => {
		const user = await createUser(t.services);
		for (let i = 0; i < 3; i++)
			await notifyUser(t.services, user.id, { category: 'projects', type: 'test', title: `N${i}` });
		expect(await markAllNotificationsRead(t.services.db, user.id)).toBe(3);
		expect(await countUnread(t.services.db, user.id)).toBe(0);
	});
});

describe('PostgreSQL rate-limit store', () => {
	it('counts atomically under concurrency and resets after the window', async () => {
		const limiter = createRateLimiter(createPostgresStore(t.services.db));
		const rule = { name: 'pg-test', limit: 5, windowMs: 400 };
		const results = await Promise.all(
			Array.from({ length: 8 }, () => limiter.consume(rule, 'shared'))
		);
		expect(results.filter((r) => r.allowed)).toHaveLength(5);

		await new Promise((resolve) => setTimeout(resolve, 500));
		expect((await limiter.consume(rule, 'shared')).allowed).toBe(true);
	});

	it('expired rows are removed by the cleanup job', async () => {
		const limiter = createRateLimiter(createPostgresStore(t.services.db));
		await limiter.consume({ name: 'cleanup', limit: 1, windowMs: 1 }, 'x');
		await new Promise((resolve) => setTimeout(resolve, 20));
		const result = await runCleanup(t.services.db);
		expect(result.rateLimitRowsDeleted).toBeGreaterThan(0);
	});
});
