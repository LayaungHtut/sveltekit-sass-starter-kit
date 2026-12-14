import { afterEach, describe, expect, it, vi } from 'vitest';
import { RateLimitError } from '$lib/server/errors';
import { createMemoryStore, createRateLimiter } from '$lib/server/rate-limit';

const rule = { name: 'test', limit: 3, windowMs: 60_000 };

afterEach(() => {
	vi.useRealTimers();
});

describe('rate limiter (memory store)', () => {
	it('allows requests up to the limit, then blocks', async () => {
		const limiter = createRateLimiter(createMemoryStore());
		const results = [];
		for (let i = 0; i < 4; i++) results.push(await limiter.consume(rule, 'user-1'));
		expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
		expect(results[2].remaining).toBe(0);
		expect(results[3].retryAfterSeconds).toBeGreaterThan(0);
	});

	it('counts identifiers independently', async () => {
		const limiter = createRateLimiter(createMemoryStore());
		for (let i = 0; i < 3; i++) await limiter.consume(rule, 'a');
		expect((await limiter.consume(rule, 'b')).allowed).toBe(true);
	});

	it('starts a new window after the old one expires', async () => {
		vi.useFakeTimers();
		const limiter = createRateLimiter(createMemoryStore());
		for (let i = 0; i < 4; i++) await limiter.consume(rule, 'x');
		vi.advanceTimersByTime(rule.windowMs + 1);
		expect((await limiter.consume(rule, 'x')).allowed).toBe(true);
	});

	it('enforce() throws a RateLimitError with retry information', async () => {
		const limiter = createRateLimiter(createMemoryStore());
		for (let i = 0; i < 3; i++) await limiter.enforce(rule, 'y');
		await expect(limiter.enforce(rule, 'y')).rejects.toBeInstanceOf(RateLimitError);
	});

	it('reset() clears the counter (used after a successful sign-in)', async () => {
		const limiter = createRateLimiter(createMemoryStore());
		for (let i = 0; i < 3; i++) await limiter.consume(rule, 'z');
		await limiter.reset(rule, 'z');
		expect((await limiter.consume(rule, 'z')).allowed).toBe(true);
	});

	it('can be disabled (never in production — enforced by config validation)', async () => {
		const limiter = createRateLimiter(createMemoryStore(), { disabled: true });
		for (let i = 0; i < 10; i++) expect((await limiter.consume(rule, 'q')).allowed).toBe(true);
	});

	it('bounds memory by evicting the oldest entries', async () => {
		const store = createMemoryStore(10);
		for (let i = 0; i < 25; i++) await store.hit(`key-${i}`, 60_000);
		// The earliest keys were evicted, so they start from 1 again.
		expect((await store.hit('key-0', 60_000)).count).toBe(1);
	});
});
