import { and, desc, eq, gt, lt, ne } from 'drizzle-orm';
import type { Database } from '$lib/server/db';
import { sessions, users } from '$lib/server/db/schema';
import { randomToken, sha256Hex } from '$lib/server/crypto';
import type { RequestMeta } from '$lib/server/services/types';

/**
 * Server-side sessions.
 *
 * The browser holds a random 256-bit token in an HttpOnly cookie; the database stores only its
 * SHA-256. Sessions slide: when less than half the lifetime remains, activity extends them.
 */
const DAY = 24 * 60 * 60 * 1000;
export const SESSION_TTL_MS = 30 * DAY;
const SESSION_REFRESH_THRESHOLD_MS = SESSION_TTL_MS / 2;
/** How often `last_seen_at` is written for an active session (avoids a write per request). */
const LAST_SEEN_RESOLUTION_MS = 5 * 60 * 1000;

export interface SessionUser {
	id: string;
	email: string;
	name: string;
	emailVerified: boolean;
	avatarKey: string | null;
	onboardingCompleted: boolean;
	createdAt: Date;
}

export interface Session {
	id: string;
	userId: string;
	expiresAt: Date;
}

export interface ValidatedSession {
	session: Session;
	user: SessionUser;
	/** True when the expiry moved and the cookie should be re-issued. */
	refreshed: boolean;
}

export async function createSession(
	db: Database,
	userId: string,
	meta: RequestMeta
): Promise<{ token: string; session: Session }> {
	const token = randomToken();
	const session: Session = {
		id: sha256Hex(token),
		userId,
		expiresAt: new Date(Date.now() + SESSION_TTL_MS)
	};
	await db.insert(sessions).values({
		...session,
		ipAddress: meta.ip,
		userAgent: meta.userAgent
	});
	return { token, session };
}

export async function validateSessionToken(
	db: Database,
	token: string
): Promise<ValidatedSession | null> {
	// Tokens are 43 base64url characters; reject anything else without touching the database.
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
	const sessionId = sha256Hex(token);

	const [row] = await db
		.select({
			session: {
				id: sessions.id,
				userId: sessions.userId,
				expiresAt: sessions.expiresAt,
				lastSeenAt: sessions.lastSeenAt
			},
			user: {
				id: users.id,
				email: users.email,
				name: users.name,
				emailVerifiedAt: users.emailVerifiedAt,
				avatarKey: users.avatarKey,
				onboardingCompletedAt: users.onboardingCompletedAt,
				createdAt: users.createdAt
			}
		})
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.where(eq(sessions.id, sessionId))
		.limit(1);

	if (!row) return null;

	const now = Date.now();
	if (row.session.expiresAt.getTime() <= now) {
		await db.delete(sessions).where(eq(sessions.id, sessionId));
		return null;
	}

	let expiresAt = row.session.expiresAt;
	let refreshed = false;
	if (expiresAt.getTime() - now < SESSION_REFRESH_THRESHOLD_MS) {
		expiresAt = new Date(now + SESSION_TTL_MS);
		refreshed = true;
		await db
			.update(sessions)
			.set({ expiresAt, lastSeenAt: new Date(now) })
			.where(eq(sessions.id, sessionId));
	} else if (now - row.session.lastSeenAt.getTime() > LAST_SEEN_RESOLUTION_MS) {
		await db
			.update(sessions)
			.set({ lastSeenAt: new Date(now) })
			.where(eq(sessions.id, sessionId));
	}

	return {
		session: { id: row.session.id, userId: row.session.userId, expiresAt },
		user: toSessionUser(row.user),
		refreshed
	};
}

export function toSessionUser(user: {
	id: string;
	email: string;
	name: string;
	emailVerifiedAt: Date | null;
	avatarKey: string | null;
	onboardingCompletedAt: Date | null;
	createdAt: Date;
}): SessionUser {
	return {
		id: user.id,
		email: user.email,
		name: user.name,
		emailVerified: user.emailVerifiedAt !== null,
		avatarKey: user.avatarKey,
		onboardingCompleted: user.onboardingCompletedAt !== null,
		createdAt: user.createdAt
	};
}

export async function invalidateSession(db: Database, sessionId: string): Promise<void> {
	await db.delete(sessions).where(eq(sessions.id, sessionId));
}

/** Signs the user out everywhere, optionally keeping one session (the current one). */
export async function invalidateUserSessions(
	db: Database,
	userId: string,
	options: { exceptSessionId?: string } = {}
): Promise<number> {
	const where = options.exceptSessionId
		? and(eq(sessions.userId, userId), ne(sessions.id, options.exceptSessionId))
		: eq(sessions.userId, userId);
	const deleted = await db.delete(sessions).where(where).returning({ id: sessions.id });
	return deleted.length;
}

export async function listUserSessions(db: Database, userId: string) {
	return db
		.select({
			id: sessions.id,
			createdAt: sessions.createdAt,
			lastSeenAt: sessions.lastSeenAt,
			expiresAt: sessions.expiresAt,
			ipAddress: sessions.ipAddress,
			userAgent: sessions.userAgent
		})
		.from(sessions)
		.where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date())))
		.orderBy(desc(sessions.lastSeenAt));
}

export async function deleteExpiredSessions(db: Database): Promise<number> {
	const deleted = await db
		.delete(sessions)
		.where(lt(sessions.expiresAt, new Date()))
		.returning({ id: sessions.id });
	return deleted.length;
}
