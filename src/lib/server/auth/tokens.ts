import { and, eq, lt } from 'drizzle-orm';
import type { Database } from '$lib/server/db';
import { authTokens, type AuthTokenPurpose } from '$lib/server/db/schema';
import { randomToken, sha256Hex } from '$lib/server/crypto';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

export const TOKEN_TTL_MS: Record<AuthTokenPurpose, number> = {
	email_verification: 24 * HOUR,
	password_reset: 1 * HOUR,
	email_change: 24 * HOUR,
	mfa_challenge: 5 * MINUTE
};

/**
 * Issues a single-use token and returns the raw value (to put in an email link).
 * Issuing a new token invalidates earlier tokens of the same purpose for that user.
 */
export async function issueAuthToken(
	db: Database,
	input: { userId: string; purpose: AuthTokenPurpose; email: string }
): Promise<string> {
	const token = randomToken();
	await db
		.delete(authTokens)
		.where(and(eq(authTokens.userId, input.userId), eq(authTokens.purpose, input.purpose)));
	await db.insert(authTokens).values({
		id: sha256Hex(token),
		userId: input.userId,
		purpose: input.purpose,
		email: input.email,
		expiresAt: new Date(Date.now() + TOKEN_TTL_MS[input.purpose])
	});
	return token;
}

export interface ConsumedToken {
	userId: string;
	email: string;
}

/**
 * Atomically deletes and returns a token. Because the DELETE … RETURNING is a single statement,
 * two concurrent requests cannot both use the same token.
 */
export async function consumeAuthToken(
	db: Database,
	token: string,
	purpose: AuthTokenPurpose
): Promise<ConsumedToken | null> {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
	const [row] = await db
		.delete(authTokens)
		.where(and(eq(authTokens.id, sha256Hex(token)), eq(authTokens.purpose, purpose)))
		.returning();
	if (!row || row.expiresAt.getTime() <= Date.now()) return null;
	return { userId: row.userId, email: row.email };
}

/** Checks a token without consuming it (e.g. to show the reset form only for valid links). */
export async function peekAuthToken(
	db: Database,
	token: string,
	purpose: AuthTokenPurpose
): Promise<ConsumedToken | null> {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
	const [row] = await db
		.select()
		.from(authTokens)
		.where(and(eq(authTokens.id, sha256Hex(token)), eq(authTokens.purpose, purpose)))
		.limit(1);
	if (!row || row.expiresAt.getTime() <= Date.now()) return null;
	return { userId: row.userId, email: row.email };
}

export async function deleteExpiredAuthTokens(db: Database): Promise<number> {
	const deleted = await db
		.delete(authTokens)
		.where(lt(authTokens.expiresAt, new Date()))
		.returning({ id: authTokens.id });
	return deleted.length;
}
