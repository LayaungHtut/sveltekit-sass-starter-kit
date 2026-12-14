import { describe, expect, it } from 'vitest';
import {
	hashingLoad,
	hashPassword,
	MAX_CONCURRENT_HASHES,
	MAX_QUEUED_HASHES,
	needsRehash,
	verifyPassword
} from '$lib/server/auth/password';
import { ServiceBusyError } from '$lib/server/errors';
import { randomToken, safeEqual, sha256Hex } from '$lib/server/crypto';

describe('password hashing', () => {
	it('verifies the right password and rejects the wrong one', async () => {
		const hash = await hashPassword('correct horse battery staple');
		expect(hash).toMatch(/^scrypt\$ln=15,r=8,p=3\$/);
		expect(await verifyPassword(hash, 'correct horse battery staple')).toBe(true);
		expect(await verifyPassword(hash, 'correct horse battery stapler')).toBe(false);
	});

	it('uses a random salt', async () => {
		expect(await hashPassword('same password here')).not.toBe(
			await hashPassword('same password here')
		);
	});

	it('normalizes Unicode so visually identical passwords match', async () => {
		const composed = 'café-password-1';
		const decomposed = 'café-password-1';
		expect(await verifyPassword(await hashPassword(composed), decomposed)).toBe(true);
	});

	it('flags hashes with outdated parameters for rehashing', async () => {
		const current = await hashPassword('another long password');
		expect(needsRehash(current)).toBe(false);
		expect(needsRehash(current.replace('ln=15', 'ln=14'))).toBe(true);
		expect(needsRehash('bcrypt$whatever')).toBe(true);
	});

	it('rejects malformed or tampered hashes instead of throwing', async () => {
		expect(await verifyPassword('garbage', 'x')).toBe(false);
		expect(await verifyPassword('scrypt$ln=99,r=8,p=1$AAAA$AAAA', 'x')).toBe(false);
		// Huge block size or parallelism would allocate gigabytes of memory.
		expect(await verifyPassword('scrypt$ln=15,r=100000,p=1$AAAA$AAAA', 'x')).toBe(false);
		expect(await verifyPassword('scrypt$ln=15,r=8,p=100000$AAAA$AAAA', 'x')).toBe(false);
	});
});

describe('token helpers', () => {
	it('creates URL-safe tokens with 256 bits of entropy', () => {
		const token = randomToken();
		expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(randomToken()).not.toBe(token);
	});

	it('hashes deterministically', () => {
		expect(sha256Hex('abc')).toBe(
			'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
		);
	});

	it('compares strings safely', () => {
		expect(safeEqual('abc', 'abc')).toBe(true);
		expect(safeEqual('abc', 'abd')).toBe(false);
		expect(safeEqual('abc', 'abcd')).toBe(false);
	});
});

describe('hashing concurrency', () => {
	it('never uses every libuv thread-pool thread for hashing', () => {
		const pool = Number(process.env.UV_THREADPOOL_SIZE) || 4;
		expect(MAX_CONCURRENT_HASHES).toBeGreaterThanOrEqual(1);
		expect(MAX_CONCURRENT_HASHES).toBeLessThan(Math.max(pool, 2));
	});

	it(
		'caps parallel hashes and sheds load beyond a bounded queue',
		{ timeout: 120_000 },
		async () => {
			const hash = await hashPassword('burst baseline password');
			const extra = 5;
			const total = MAX_CONCURRENT_HASHES + MAX_QUEUED_HASHES + extra;
			let peak = 0;
			const results = await Promise.allSettled(
				Array.from({ length: total }, async () => {
					const pending = verifyPassword(hash, 'wrong password attempt');
					peak = Math.max(peak, hashingLoad().active);
					return pending;
				})
			);
			const rejected = results.filter((r) => r.status === 'rejected');
			expect(rejected).toHaveLength(extra);
			for (const r of rejected)
				expect((r as PromiseRejectedResult).reason).toBeInstanceOf(ServiceBusyError);
			expect(peak).toBeLessThanOrEqual(MAX_CONCURRENT_HASHES);
			// Everything drained: slots are released and later requests work normally.
			expect(hashingLoad()).toEqual({ active: 0, queued: 0 });
			expect(await verifyPassword(hash, 'burst baseline password')).toBe(true);
		}
	);

	it('handles bursts by queueing instead of failing', async () => {
		const hashes = await Promise.all(
			Array.from({ length: 12 }, (_, i) => hashPassword(`burst password ${i}`))
		);
		expect(new Set(hashes).size).toBe(12);
		expect(await verifyPassword(hashes[11], 'burst password 11')).toBe(true);
	});
});
