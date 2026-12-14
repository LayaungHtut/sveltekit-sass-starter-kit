import { and, eq, isNull } from 'drizzle-orm';
import {
	hashPassword,
	needsRehash,
	verifyAgainstDummy,
	verifyPassword
} from '$lib/server/auth/password';
import {
	createSession,
	invalidateSession,
	invalidateUserSessions,
	toSessionUser,
	type Session,
	type SessionUser
} from '$lib/server/auth/sessions';
import { consumeAuthToken, issueAuthToken } from '$lib/server/auth/tokens';
import { sessions, users } from '$lib/server/db/schema';
import type { Database } from '$lib/server/db';
import {
	BadRequestError,
	ConflictError,
	isUniqueViolation,
	UnauthorizedError,
	ValidationError
} from '$lib/server/errors';
import { errorDetails } from '$lib/server/logger';
import { RATE_LIMITS } from '$lib/server/rate-limit';
import { recordAudit } from './audit';
import type { AppServices } from './container';
import { isMfaEnabled } from './mfa';
import { notifyUser } from './notifications';
import { userActor, type RequestMeta } from './types';

/** Paths used in emailed links. Each maps to a route under src/routes/(auth). */
export const AUTH_LINKS = {
	verifyEmail: (token: string) => `/verify-email/${token}`,
	resetPassword: (token: string) => `/reset-password/${token}`,
	confirmEmailChange: (token: string) => `/confirm-email/${token}`
};

const INVALID_CREDENTIALS = 'Invalid email or password.';

export type UserRecord = typeof users.$inferSelect;

export async function findUserByEmail(db: Database, email: string): Promise<UserRecord | null> {
	const [user] = await db
		.select()
		.from(users)
		.where(eq(users.email, email.trim().toLowerCase()))
		.limit(1);
	return user ?? null;
}

export async function findUserById(db: Database, id: string): Promise<UserRecord | null> {
	const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
	return user ?? null;
}

export interface AuthResult {
	user: SessionUser;
	token: string;
	session: Session;
}

export async function registerUser(
	s: AppServices,
	input: { name: string; email: string; password: string },
	meta: RequestMeta
): Promise<AuthResult & { verificationEmailSent: boolean }> {
	if (meta.ip) await s.rateLimiter.enforce(RATE_LIMITS.register, meta.ip);

	const emailTaken = () =>
		new ConflictError('An account with this email already exists.', {
			email: ['An account with this email already exists. Try signing in instead.']
		});

	if (await findUserByEmail(s.db, input.email)) throw emailTaken();

	const passwordHash = await hashPassword(input.password);
	let user: UserRecord;
	try {
		[user] = await s.db
			.insert(users)
			.values({ email: input.email, name: input.name, passwordHash })
			.returning();
	} catch (error) {
		// Two concurrent registrations with the same email: the unique index decides.
		if (isUniqueViolation(error)) throw emailTaken();
		throw error;
	}

	await recordAudit(s.db, {
		organizationId: null,
		actor: userActor(user),
		action: 'auth.registered',
		meta
	});
	const { token, session } = await createSession(s.db, user.id, meta);
	const verificationEmailSent = await trySendVerificationEmail(s, user);

	return { user: toSessionUser(user), token, session, verificationEmailSent };
}

export async function loginUser(
	s: AppServices,
	input: { email: string; password: string },
	meta: RequestMeta
): Promise<AuthResult> {
	if (meta.ip) await s.rateLimiter.enforce(RATE_LIMITS.loginByIp, meta.ip);
	await s.rateLimiter.enforce(RATE_LIMITS.loginByAccount, input.email);

	const user = await findUserByEmail(s.db, input.email);
	if (!user) {
		await verifyAgainstDummy(input.password);
		throw new UnauthorizedError(INVALID_CREDENTIALS);
	}

	if (!(await verifyPassword(user.passwordHash, input.password))) {
		await recordAudit(s.db, {
			organizationId: null,
			actor: userActor(user),
			action: 'auth.login_failed',
			meta
		});
		throw new UnauthorizedError(INVALID_CREDENTIALS);
	}

	if (needsRehash(user.passwordHash)) {
		await s.db
			.update(users)
			.set({ passwordHash: await hashPassword(input.password) })
			.where(eq(users.id, user.id));
	}

	// A successful sign-in clears the per-account counter so legitimate users are not locked out.
	await s.rateLimiter.reset(RATE_LIMITS.loginByAccount, input.email);
	const { token, session } = await createSession(s.db, user.id, meta);
	await recordAudit(s.db, {
		organizationId: null,
		actor: userActor(user),
		action: 'auth.login',
		meta
	});
	return { user: toSessionUser(user), token, session };
}

export type LoginOutcome =
	| { status: 'authenticated'; result: AuthResult }
	| { status: 'mfa_required'; challengeToken: string; userId: string };

/**
 * Authenticates email + password and either creates a session immediately or issues a
 * short-lived MFA challenge token when two-factor authentication is enabled.
 */
export async function loginOrChallenge(
	s: AppServices,
	input: { email: string; password: string },
	meta: RequestMeta
): Promise<LoginOutcome> {
	if (meta.ip) await s.rateLimiter.enforce(RATE_LIMITS.loginByIp, meta.ip);
	await s.rateLimiter.enforce(RATE_LIMITS.loginByAccount, input.email);

	const user = await findUserByEmail(s.db, input.email);
	if (!user) {
		await verifyAgainstDummy(input.password);
		throw new UnauthorizedError(INVALID_CREDENTIALS);
	}

	if (!(await verifyPassword(user.passwordHash, input.password))) {
		await recordAudit(s.db, {
			organizationId: null,
			actor: userActor(user),
			action: 'auth.login_failed',
			meta
		});
		throw new UnauthorizedError(INVALID_CREDENTIALS);
	}

	if (needsRehash(user.passwordHash)) {
		await s.db
			.update(users)
			.set({ passwordHash: await hashPassword(input.password) })
			.where(eq(users.id, user.id));
	}

	await s.rateLimiter.reset(RATE_LIMITS.loginByAccount, input.email);

	if (await isMfaEnabled(s.db, user.id)) {
		const challengeToken = await issueAuthToken(s.db, {
			userId: user.id,
			purpose: 'mfa_challenge',
			email: user.email
		});
		return { status: 'mfa_required', challengeToken, userId: user.id };
	}

	const { token, session } = await createSession(s.db, user.id, meta);
	await recordAudit(s.db, {
		organizationId: null,
		actor: userActor(user),
		action: 'auth.login',
		meta
	});
	return { status: 'authenticated', result: { user: toSessionUser(user), token, session } };
}

export async function logoutUser(
	s: AppServices,
	input: { sessionId: string; user: SessionUser },
	meta: RequestMeta
): Promise<void> {
	await invalidateSession(s.db, input.sessionId);
	await recordAudit(s.db, {
		organizationId: null,
		actor: userActor(input.user),
		action: 'auth.logout',
		meta
	});
}

/** Sends (or re-sends) the verification email. Returns false if the transport failed. */
export async function trySendVerificationEmail(
	s: AppServices,
	user: Pick<UserRecord, 'id' | 'email' | 'name' | 'emailVerifiedAt'>
): Promise<boolean> {
	if (user.emailVerifiedAt) return true;
	const token = await issueAuthToken(s.db, {
		userId: user.id,
		purpose: 'email_verification',
		email: user.email
	});
	try {
		await s.email.sendVerificationEmail(user.email, {
			name: user.name,
			url: `${s.config.appUrl}${AUTH_LINKS.verifyEmail(token)}`
		});
		return true;
	} catch (error) {
		s.logger.error('Verification email failed', { userId: user.id, error: errorDetails(error) });
		return false;
	}
}

export async function resendVerificationEmail(s: AppServices, userId: string): Promise<boolean> {
	await s.rateLimiter.enforce(RATE_LIMITS.emailVerification, userId);
	const user = await findUserById(s.db, userId);
	if (!user) throw new UnauthorizedError();
	return trySendVerificationEmail(s, user);
}

export async function verifyEmail(
	s: AppServices,
	token: string,
	meta: RequestMeta
): Promise<UserRecord> {
	const consumed = await consumeAuthToken(s.db, token, 'email_verification');
	const invalid = new BadRequestError(
		'This verification link is invalid or has expired. Request a new one from your account.'
	);
	if (!consumed) throw invalid;

	const user = await findUserById(s.db, consumed.userId);
	// The token was issued for a specific address; it is void if the email changed since.
	if (!user || user.email !== consumed.email) throw invalid;

	if (!user.emailVerifiedAt) {
		const [updated] = await s.db
			.update(users)
			.set({ emailVerifiedAt: new Date() })
			.where(eq(users.id, user.id))
			.returning();
		await recordAudit(s.db, {
			organizationId: null,
			actor: userActor(user),
			action: 'auth.email_verified',
			meta
		});
		return updated;
	}
	return user;
}

/**
 * Starts a password reset. Always resolves the same way whether or not the account exists,
 * so the response cannot be used to discover registered emails.
 */
export async function requestPasswordReset(
	s: AppServices,
	email: string,
	meta: RequestMeta
): Promise<void> {
	if (meta.ip) await s.rateLimiter.enforce(RATE_LIMITS.passwordResetByIp, meta.ip);
	await s.rateLimiter.enforce(RATE_LIMITS.passwordResetByAccount, email);

	const user = await findUserByEmail(s.db, email);
	if (!user) return;

	const token = await issueAuthToken(s.db, {
		userId: user.id,
		purpose: 'password_reset',
		email: user.email
	});
	try {
		await s.email.sendPasswordResetEmail(user.email, {
			name: user.name,
			url: `${s.config.appUrl}${AUTH_LINKS.resetPassword(token)}`
		});
	} catch (error) {
		s.logger.error('Password reset email failed', { userId: user.id, error: errorDetails(error) });
	}
	await recordAudit(s.db, {
		organizationId: null,
		actor: userActor(user),
		action: 'auth.password_reset_requested',
		meta
	});
}

export async function resetPassword(
	s: AppServices,
	input: { token: string; password: string },
	meta: RequestMeta
): Promise<AuthResult> {
	const consumed = await consumeAuthToken(s.db, input.token, 'password_reset');
	const invalid = new BadRequestError(
		'This reset link is invalid or has expired. Request a new one.'
	);
	if (!consumed) throw invalid;

	const user = await findUserById(s.db, consumed.userId);
	if (!user || user.email !== consumed.email) throw invalid;

	const passwordHash = await hashPassword(input.password);
	await s.db.transaction(async (tx) => {
		await tx
			.update(users)
			// Following a link sent to the address proves control of it.
			.set({ passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? new Date() })
			.where(eq(users.id, user.id));
		// Anyone who knew the old password is signed out everywhere.
		await invalidateUserSessions(tx, user.id);
		await recordAudit(tx, {
			organizationId: null,
			actor: userActor(user),
			action: 'auth.password_reset',
			meta
		});
	});

	await notifyUser(s, user.id, {
		category: 'security',
		type: 'auth.password_reset',
		title: 'Your password was reset',
		body: 'If you did not do this, reset your password again immediately and contact support.',
		link: '/app/settings/security'
	});

	const { token, session } = await createSession(s.db, user.id, meta);
	const fresh = await findUserById(s.db, user.id);
	return { user: toSessionUser(fresh ?? user), token, session };
}

export async function changePassword(
	s: AppServices,
	input: { userId: string; currentSessionId: string; currentPassword: string; newPassword: string },
	meta: RequestMeta
): Promise<{ token: string; session: Session }> {
	await s.rateLimiter.enforce(RATE_LIMITS.sensitiveAction, input.userId);
	const user = await findUserById(s.db, input.userId);
	if (!user) throw new UnauthorizedError();

	if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
		throw new ValidationError({ currentPassword: ['Your current password is incorrect.'] });
	}

	const passwordHash = await hashPassword(input.newPassword);
	const result = await s.db.transaction(async (tx) => {
		await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
		// Sign out every other device and rotate the current session token.
		await invalidateUserSessions(tx, user.id);
		const created = await createSession(tx, user.id, meta);
		await recordAudit(tx, {
			organizationId: null,
			actor: userActor(user),
			action: 'auth.password_changed',
			meta
		});
		return created;
	});

	await notifyUser(s, user.id, {
		category: 'security',
		type: 'auth.password_changed',
		title: 'Your password was changed',
		body: 'Other devices have been signed out. If this was not you, reset your password immediately.',
		link: '/app/settings/security'
	});
	return result;
}

export async function requestEmailChange(
	s: AppServices,
	input: { userId: string; newEmail: string; password: string },
	meta: RequestMeta
): Promise<void> {
	await s.rateLimiter.enforce(RATE_LIMITS.sensitiveAction, input.userId);
	const user = await findUserById(s.db, input.userId);
	if (!user) throw new UnauthorizedError();

	if (!(await verifyPassword(user.passwordHash, input.password))) {
		throw new ValidationError({ password: ['Your password is incorrect.'] });
	}
	if (input.newEmail === user.email) {
		throw new ValidationError({ newEmail: ['This is already your email address.'] });
	}
	if (await findUserByEmail(s.db, input.newEmail)) {
		throw new ValidationError({ newEmail: ['This email address is already in use.'] });
	}

	const token = await issueAuthToken(s.db, {
		userId: user.id,
		purpose: 'email_change',
		email: input.newEmail
	});
	await s.email.sendEmailChangeEmail(input.newEmail, {
		name: user.name,
		newEmail: input.newEmail,
		url: `${s.config.appUrl}${AUTH_LINKS.confirmEmailChange(token)}`
	});
	await recordAudit(s.db, {
		organizationId: null,
		actor: userActor(user),
		action: 'auth.email_change_requested',
		metadata: { newEmail: input.newEmail },
		meta
	});
}

export async function confirmEmailChange(
	s: AppServices,
	token: string,
	meta: RequestMeta
): Promise<UserRecord> {
	const consumed = await consumeAuthToken(s.db, token, 'email_change');
	if (!consumed) throw new BadRequestError('This confirmation link is invalid or has expired.');

	const user = await findUserById(s.db, consumed.userId);
	if (!user) throw new BadRequestError('This confirmation link is invalid or has expired.');
	const previousEmail = user.email;

	let updated: UserRecord;
	try {
		[updated] = await s.db
			.update(users)
			.set({ email: consumed.email, emailVerifiedAt: new Date() })
			.where(eq(users.id, user.id))
			.returning();
	} catch (error) {
		if (isUniqueViolation(error))
			throw new ConflictError('This email address is already in use by another account.');
		throw error;
	}

	await recordAudit(s.db, {
		organizationId: null,
		actor: userActor(updated),
		action: 'auth.email_changed',
		metadata: { from: previousEmail, to: consumed.email },
		meta
	});

	// Tell the previous address, so an account takeover does not go unnoticed.
	try {
		await s.email.sendNotificationEmail(previousEmail, {
			name: user.name,
			title: 'Your email address was changed',
			body: `The email address on your account was changed to ${consumed.email}. If you did not make this change, contact support immediately.`,
			url: null
		});
	} catch (error) {
		s.logger.warn('Email-change notice to previous address failed', {
			userId: user.id,
			error: errorDetails(error)
		});
	}
	return updated;
}

export async function revokeSession(
	s: AppServices,
	input: { user: SessionUser; sessionId: string },
	meta: RequestMeta
): Promise<boolean> {
	const deleted = await s.db
		.delete(sessions)
		.where(and(eq(sessions.id, input.sessionId), eq(sessions.userId, input.user.id)))
		.returning({ id: sessions.id });
	if (deleted.length > 0) {
		await recordAudit(s.db, {
			organizationId: null,
			actor: userActor(input.user),
			action: 'auth.session_revoked',
			meta
		});
	}
	return deleted.length > 0;
}

export async function revokeOtherSessions(
	s: AppServices,
	input: { user: SessionUser; currentSessionId: string },
	meta: RequestMeta
): Promise<number> {
	const count = await invalidateUserSessions(s.db, input.user.id, {
		exceptSessionId: input.currentSessionId
	});
	await recordAudit(s.db, {
		organizationId: null,
		actor: userActor(input.user),
		action: 'auth.other_sessions_revoked',
		metadata: { count },
		meta
	});
	return count;
}

export async function completeOnboarding(db: Database, userId: string): Promise<void> {
	await db
		.update(users)
		.set({ onboardingCompletedAt: new Date() })
		.where(and(eq(users.id, userId), isNull(users.onboardingCompletedAt)));
}
