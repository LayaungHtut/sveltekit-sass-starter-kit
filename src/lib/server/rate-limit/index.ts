import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { Database } from '$lib/server/db';
import { rateLimits } from '$lib/server/db/schema';
import { RateLimitError } from '$lib/server/errors';

/**
 * Provider-independent rate limiting (fixed window).
 *
 * Application code calls `rateLimiter.consume(RATE_LIMITS.login, identifier)` and never knows
 * which store is behind it:
 *
 *  - `memory`   — per-process Map. Fine for one server process; counters are NOT shared between
 *                 instances and reset on restart. Default in development.
 *  - `postgres` — atomic upsert on the `rate_limits` table. Shared by every instance that uses
 *                 the same database. Default in production.
 *
 * A Redis/Upstash store only needs to implement `RateLimitStore`. See docs/api.md#rate-limiting.
 */
export interface RateLimitRule {
	/** Namespaces the counter, e.g. "login". */
	name: string;
	limit: number;
	windowMs: number;
}

export interface RateLimitResult {
	allowed: boolean;
	limit: number;
	remaining: number;
	resetAt: Date;
	retryAfterSeconds: number;
}

export interface RateLimitStore {
	/** Increments the counter for `key` and returns the new count and window end. */
	hit(key: string, windowMs: number): Promise<{ count: number; resetAt: Date }>;
	reset(key: string): Promise<void>;
}

export interface RateLimiter {
	consume(rule: RateLimitRule, identifier: string): Promise<RateLimitResult>;
	/** Like `consume`, but throws `RateLimitError` when the limit is exceeded. */
	enforce(rule: RateLimitRule, identifier: string): Promise<RateLimitResult>;
	reset(rule: RateLimitRule, identifier: string): Promise<void>;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** All limits in one place so they can be reviewed and tuned together. */
export const RATE_LIMITS = {
	loginByIp: { name: 'login:ip', limit: 30, windowMs: 15 * MINUTE },
	loginByAccount: { name: 'login:account', limit: 10, windowMs: 15 * MINUTE },
	register: { name: 'register:ip', limit: 10, windowMs: HOUR },
	passwordResetByIp: { name: 'password-reset:ip', limit: 10, windowMs: HOUR },
	passwordResetByAccount: { name: 'password-reset:account', limit: 3, windowMs: HOUR },
	emailVerification: { name: 'email-verification:user', limit: 5, windowMs: HOUR },
	sensitiveAction: { name: 'sensitive:user', limit: 10, windowMs: 15 * MINUTE },
	invitations: { name: 'invitations:org', limit: 50, windowMs: HOUR },
	api: { name: 'api:key', limit: 600, windowMs: MINUTE },
	apiUnauthenticated: { name: 'api:ip', limit: 60, windowMs: MINUTE }
} as const satisfies Record<string, RateLimitRule>;

/**
 * Identifiers (IP addresses, emails) are hashed before they are stored, so the rate-limit table
 * and memory never hold personal data in clear text.
 */
function counterKey(rule: RateLimitRule, identifier: string): string {
	return `${rule.name}:${createHash('sha256').update(identifier).digest('base64url').slice(0, 32)}`;
}

export function createRateLimiter(
	store: RateLimitStore,
	options: { disabled?: boolean } = {}
): RateLimiter {
	const consume = async (rule: RateLimitRule, identifier: string): Promise<RateLimitResult> => {
		if (options.disabled) {
			return {
				allowed: true,
				limit: rule.limit,
				remaining: rule.limit,
				resetAt: new Date(Date.now() + rule.windowMs),
				retryAfterSeconds: 0
			};
		}
		const { count, resetAt } = await store.hit(counterKey(rule, identifier), rule.windowMs);
		const allowed = count <= rule.limit;
		return {
			allowed,
			limit: rule.limit,
			remaining: Math.max(0, rule.limit - count),
			resetAt,
			retryAfterSeconds: allowed
				? 0
				: Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000))
		};
	};

	return {
		consume,
		async enforce(rule, identifier) {
			const result = await consume(rule, identifier);
			if (!result.allowed) throw new RateLimitError(result.retryAfterSeconds);
			return result;
		},
		reset: (rule, identifier) => store.reset(counterKey(rule, identifier))
	};
}

/**
 * In-memory store. Bounded so that a flood of unique identifiers cannot exhaust memory:
 * expired entries are swept periodically and the oldest entries are dropped past `maxEntries`.
 */
export function createMemoryStore(maxEntries = 50_000): RateLimitStore {
	const entries = new Map<string, { count: number; resetAt: number }>();
	let lastSweep = Date.now();

	const sweep = (now: number) => {
		for (const [key, entry] of entries) if (entry.resetAt <= now) entries.delete(key);
		while (entries.size > maxEntries) {
			const oldest = entries.keys().next().value;
			if (oldest === undefined) break;
			entries.delete(oldest);
		}
		lastSweep = now;
	};

	return {
		async hit(key, windowMs) {
			const now = Date.now();
			if (now - lastSweep > MINUTE || entries.size > maxEntries) sweep(now);
			const existing = entries.get(key);
			if (!existing || existing.resetAt <= now) {
				const fresh = { count: 1, resetAt: now + windowMs };
				entries.set(key, fresh);
				return { count: 1, resetAt: new Date(fresh.resetAt) };
			}
			existing.count += 1;
			return { count: existing.count, resetAt: new Date(existing.resetAt) };
		},
		async reset(key) {
			entries.delete(key);
		}
	};
}

/**
 * PostgreSQL store. A single `INSERT … ON CONFLICT DO UPDATE` is atomic, so concurrent requests
 * on any number of instances are counted correctly. Uses the database clock, not the app's.
 * Expired rows are removed by `npm run maintenance:cleanup`.
 */
export function createPostgresStore(db: Database): RateLimitStore {
	return {
		async hit(key, windowMs) {
			const windowEnd = sql`now() + (${windowMs} * interval '1 millisecond')`;
			const [row] = await db
				.insert(rateLimits)
				.values({ key, count: 1, resetAt: windowEnd })
				.onConflictDoUpdate({
					target: rateLimits.key,
					set: {
						count: sql`case when ${rateLimits.resetAt} <= now() then 1 else ${rateLimits.count} + 1 end`,
						resetAt: sql`case when ${rateLimits.resetAt} <= now() then ${windowEnd} else ${rateLimits.resetAt} end`
					}
				})
				.returning({ count: rateLimits.count, resetAt: rateLimits.resetAt });
			return { count: row.count, resetAt: row.resetAt };
		},
		async reset(key) {
			await db.delete(rateLimits).where(sql`${rateLimits.key} = ${key}`);
		}
	};
}
