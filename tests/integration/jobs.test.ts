import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backgroundJobs } from '$lib/server/db/schema';
import { setupTestContext, type TestContext } from './helpers';

let ctx: TestContext;

beforeAll(async () => {
	ctx = await setupTestContext();
});

afterAll(async () => {
	await ctx?.close();
});

describe('background job queue', () => {
	it('enqueues, claims, executes, and completes a job', async () => {
		const seen: Array<Record<string, unknown>> = [];
		ctx.services.jobs.register('demo.greet', async (payload) => {
			seen.push(payload);
		});

		const { id } = await ctx.services.jobs.enqueue('demo.greet', { who: 'world' });
		const processed = await ctx.services.jobs.processAll();
		expect(processed).toBe(1);
		expect(seen).toEqual([{ who: 'world' }]);

		const [row] = await ctx.services.db
			.select()
			.from(backgroundJobs)
			.where(eq(backgroundJobs.id, id));
		expect(row.status).toBe('completed');
		expect(row.attempts).toBe(1);
		expect(row.completedAt).toBeInstanceOf(Date);
	});

	it('retries failing jobs and marks them failed after maxAttempts', async () => {
		ctx.services.jobs.register('demo.fail', async () => {
			throw new Error('boom');
		});

		const { id } = await ctx.services.jobs.enqueue('demo.fail', {}, { maxAttempts: 2 });
		await ctx.services.jobs.processNext();

		let [row] = await ctx.services.db
			.select()
			.from(backgroundJobs)
			.where(eq(backgroundJobs.id, id));
		expect(row.status).toBe('pending');
		expect(row.attempts).toBe(1);
		expect(row.lastError).toContain('boom');

		// Move runAt into the past so the retry runs immediately.
		await ctx.services.db
			.update(backgroundJobs)
			.set({ runAt: new Date(Date.now() - 1000) })
			.where(eq(backgroundJobs.id, id));

		await ctx.services.jobs.processNext();
		[row] = await ctx.services.db.select().from(backgroundJobs).where(eq(backgroundJobs.id, id));
		expect(row.status).toBe('failed');
		expect(row.attempts).toBe(2);
	});
});
