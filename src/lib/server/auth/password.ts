import {
	randomBytes,
	scrypt as scryptCallback,
	timingSafeEqual,
	type ScryptOptions
} from 'node:crypto';
import { availableParallelism } from 'node:os';
import { ServiceBusyError } from '$lib/server/errors';

/**
 * Password hashing with scrypt (built into Node — no native dependency).
 *
 * Parameters follow the OWASP Password Storage Cheat Sheet (N=2^15, r=8, p=3, ≈32 MiB).
 * Hashes are self-describing (`scrypt$ln=15,r=8,p=3$<salt>$<hash>`), so parameters can be raised
 * later: `needsRehash()` reports old hashes and the login flow upgrades them transparently.
 */
const CURRENT = { ln: 15, r: 8, p: 3 } as const;
const KEY_LENGTH = 32;
const SALT_BYTES = 16;

interface Params {
	ln: number;
	r: number;
	p: number;
}

/**
 * Each hash needs ~32 MiB and a CPU core for ~100 ms, and runs on Node's libuv thread pool
 * (UV_THREADPOOL_SIZE, default 4), which file reads, DNS lookups and compression share. A burst
 * of sign-in attempts from many IPs (which per-IP rate limits cannot stop) must neither exhaust
 * memory nor starve that pool, so:
 *  - at most `MAX_CONCURRENT_HASHES` run at once, always leaving one pool thread free;
 *  - at most `MAX_QUEUED_HASHES` wait (a few seconds of work); beyond that requests fail
 *    fast with `ServiceBusyError` (HTTP 503) instead of piling up.
 * Raise UV_THREADPOOL_SIZE on servers with many cores to allow more parallel hashing.
 */
const THREAD_POOL_SIZE = Number(process.env.UV_THREADPOOL_SIZE) || 4;
export const MAX_CONCURRENT_HASHES = Math.max(
	1,
	Math.min(availableParallelism(), THREAD_POOL_SIZE - 1)
);
export const MAX_QUEUED_HASHES = MAX_CONCURRENT_HASHES * 16;
let activeHashes = 0;
const waiting: (() => void)[] = [];

async function withHashingSlot<T>(fn: () => Promise<T>): Promise<T> {
	if (activeHashes < MAX_CONCURRENT_HASHES) {
		activeHashes += 1;
	} else {
		if (waiting.length >= MAX_QUEUED_HASHES) throw new ServiceBusyError();
		// The finishing hash hands its slot directly to us (activeHashes stays the same).
		await new Promise<void>((resolve) => waiting.push(resolve));
	}
	try {
		return await fn();
	} finally {
		const next = waiting.shift();
		if (next) next();
		else activeHashes -= 1;
	}
}

/** Current load, for tests and diagnostics. */
export function hashingLoad(): { active: number; queued: number } {
	return { active: activeHashes, queued: waiting.length };
}

function scrypt(password: string, salt: Buffer, params: Params): Promise<Buffer> {
	return withHashingSlot(() => rawScrypt(password, salt, params));
}

function rawScrypt(password: string, salt: Buffer, params: Params): Promise<Buffer> {
	const N = 2 ** params.ln;
	const options: ScryptOptions = {
		N,
		r: params.r,
		p: params.p,
		// scrypt needs 128 * N * r bytes; allow headroom above Node's 32 MiB default.
		maxmem: 256 * N * params.r
	};
	return new Promise((resolve, reject) => {
		scryptCallback(password, salt, KEY_LENGTH, options, (error, key) =>
			error ? reject(error) : resolve(key)
		);
	});
}

/** Unicode-normalize so the same visible password always hashes the same way. */
function normalize(password: string): string {
	return password.normalize('NFKC');
}

export async function hashPassword(password: string): Promise<string> {
	const salt = randomBytes(SALT_BYTES);
	const key = await scrypt(normalize(password), salt, CURRENT);
	return `scrypt$ln=${CURRENT.ln},r=${CURRENT.r},p=${CURRENT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

function parse(hash: string): { params: Params; salt: Buffer; key: Buffer } | null {
	const parts = hash.split('$');
	if (parts.length !== 4 || parts[0] !== 'scrypt') return null;
	const params = Object.fromEntries(
		parts[1].split(',').map((pair) => {
			const [name, value] = pair.split('=');
			return [name, Number(value)];
		})
	) as Partial<Params>;
	const { ln, r, p } = params;
	if (![ln, r, p].every((value) => Number.isInteger(value) && (value as number) > 0)) return null;
	// Refuse absurd work factors from a tampered hash (they would allocate gigabytes).
	if ((ln as number) > 20 || (r as number) > 32 || (p as number) > 16) return null;
	return {
		params: { ln: ln as number, r: r as number, p: p as number },
		salt: Buffer.from(parts[2], 'base64'),
		key: Buffer.from(parts[3], 'base64')
	};
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
	const parsed = parse(hash);
	if (!parsed) return false;
	const candidate = await scrypt(normalize(password), parsed.salt, parsed.params);
	return candidate.length === parsed.key.length && timingSafeEqual(candidate, parsed.key);
}

export function needsRehash(hash: string): boolean {
	const parsed = parse(hash);
	if (!parsed) return true;
	return (
		parsed.params.ln !== CURRENT.ln ||
		parsed.params.r !== CURRENT.r ||
		parsed.params.p !== CURRENT.p
	);
}

let dummyHash: Promise<string> | undefined;

/**
 * Verifies against a throwaway hash so that "unknown email" takes as long as "wrong password",
 * which prevents account enumeration through response timing.
 */
export async function verifyAgainstDummy(password: string): Promise<false> {
	dummyHash ??= hashPassword('dummy-password-for-timing-equalization').catch((error) => {
		dummyHash = undefined; // e.g. ServiceBusyError: try again on the next request
		throw error;
	});
	await verifyPassword(await dummyHash, password);
	return false;
}
