import { and, count, eq, isNull } from 'drizzle-orm';
import { brand } from '$lib/config/brand';
import { verifyPassword } from '$lib/server/auth/password';
import { createSession, toSessionUser, type SessionUser } from '$lib/server/auth/sessions';
import { consumeAuthToken, peekAuthToken } from '$lib/server/auth/tokens';
import {
	buildOtpAuthUri,
	generateRecoveryCodes,
	generateTotpSecret,
	normalizeRecoveryCode,
	verifyTotpCode
} from '$lib/server/auth/totp';
import { sha256Hex } from '$lib/server/crypto';
import type { Database } from '$lib/server/db';
import { mfaRecoveryCodes, userMfa, users } from '$lib/server/db/schema';
import { BadRequestError, UnauthorizedError, ValidationError } from '$lib/server/errors';
import { RATE_LIMITS } from '$lib/server/rate-limit';
import { recordAudit } from './audit';
import type { AuthResult } from './auth';
import type { AppServices } from './container';
import { userActor, type RequestMeta } from './types';

export interface MfaStatus {
	enabled: boolean;
	enabledAt: Date | null;
	pendingSetup: boolean;
	remainingRecoveryCodes: number;
}

export async function getMfaStatus(db: Database, userId: string): Promise<MfaStatus> {
	const [[record], [codeRow]] = await Promise.all([
		db.select().from(userMfa).where(eq(userMfa.userId, userId)).limit(1),
		db
			.select({ total: count() })
			.from(mfaRecoveryCodes)
			.where(and(eq(mfaRecoveryCodes.userId, userId), isNull(mfaRecoveryCodes.usedAt)))
	]);

	return {
		enabled: Boolean(record?.enabledAt),
		enabledAt: record?.enabledAt ?? null,
		pendingSetup: Boolean(record && !record.enabledAt),
		remainingRecoveryCodes: Number(codeRow?.total ?? 0)
	};
}

export async function isMfaEnabled(db: Database, userId: string): Promise<boolean> {
	const [record] = await db
		.select({ enabledAt: userMfa.enabledAt })
		.from(userMfa)
		.where(eq(userMfa.userId, userId))
		.limit(1);
	return Boolean(record?.enabledAt);
}

export async function beginMfaEnrollment(
	s: AppServices,
	user: SessionUser
): Promise<{ secret: string; otpAuthUri: string }> {
	const existing = await getMfaStatus(s.db, user.id);
	if (existing.enabled) {
		throw new BadRequestError('Two-factor authentication is already enabled.');
	}

	const secret = generateTotpSecret();
	await s.db
		.insert(userMfa)
		.values({ userId: user.id, secret, enabledAt: null })
		.onConflictDoUpdate({
			target: userMfa.userId,
			set: { secret, enabledAt: null, updatedAt: new Date() }
		});

	return {
		secret,
		otpAuthUri: buildOtpAuthUri({
			issuer: brand.name,
			accountName: user.email,
			secret
		})
	};
}

export async function confirmMfaEnrollment(
	s: AppServices,
	input: { user: SessionUser; code: string },
	meta: RequestMeta
): Promise<{ recoveryCodes: string[] }> {
	const [record] = await s.db
		.select()
		.from(userMfa)
		.where(eq(userMfa.userId, input.user.id))
		.limit(1);

	if (!record || record.enabledAt) {
		throw new BadRequestError('Start two-factor setup before verifying a code.');
	}

	if (!verifyTotpCode(record.secret, input.code)) {
		throw new ValidationError(
			{ code: ['Enter the 6-digit code from your authenticator app.'] },
			'That code is invalid or expired. Check your authenticator app.'
		);
	}

	const recoveryCodes = generateRecoveryCodes(8);
	const now = new Date();

	await s.db.transaction(async (tx) => {
		await tx
			.update(userMfa)
			.set({ enabledAt: now, updatedAt: now })
			.where(eq(userMfa.userId, input.user.id));

		await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, input.user.id));
		await tx.insert(mfaRecoveryCodes).values(
			recoveryCodes.map((code) => ({
				userId: input.user.id,
				codeHash: sha256Hex(normalizeRecoveryCode(code))
			}))
		);

		await recordAudit(tx, {
			organizationId: null,
			actor: userActor(input.user),
			action: 'auth.mfa_enabled',
			meta
		});
	});

	return { recoveryCodes };
}

export async function disableMfa(
	s: AppServices,
	input: { user: SessionUser; password: string; code: string },
	meta: RequestMeta
): Promise<void> {
	const [userRow] = await s.db.select().from(users).where(eq(users.id, input.user.id)).limit(1);
	if (!userRow || !(await verifyPassword(userRow.passwordHash, input.password))) {
		throw new ValidationError(
			{ password: ['Current password is incorrect.'] },
			'Current password is incorrect.'
		);
	}

	const verified = await verifyUserMfaCode(s, { userId: input.user.id, code: input.code }, meta);
	if (!verified) {
		throw new ValidationError(
			{ code: ['Invalid authentication or recovery code.'] },
			'Invalid authentication or recovery code.'
		);
	}

	await s.db.transaction(async (tx) => {
		await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, input.user.id));
		await tx.delete(userMfa).where(eq(userMfa.userId, input.user.id));
		await recordAudit(tx, {
			organizationId: null,
			actor: userActor(input.user),
			action: 'auth.mfa_disabled',
			meta
		});
	});
}

/**
 * Verifies either a 6-digit TOTP code or a single-use recovery code for a user with MFA enabled.
 */
export async function verifyUserMfaCode(
	s: AppServices,
	input: { userId: string; code: string },
	meta: RequestMeta
): Promise<'totp' | 'recovery' | null> {
	const [record] = await s.db
		.select()
		.from(userMfa)
		.where(eq(userMfa.userId, input.userId))
		.limit(1);
	if (!record?.enabledAt) return null;

	if (verifyTotpCode(record.secret, input.code)) {
		return 'totp';
	}

	const codeHash = sha256Hex(normalizeRecoveryCode(input.code));
	const [used] = await s.db
		.update(mfaRecoveryCodes)
		.set({ usedAt: new Date() })
		.where(
			and(
				eq(mfaRecoveryCodes.userId, input.userId),
				eq(mfaRecoveryCodes.codeHash, codeHash),
				isNull(mfaRecoveryCodes.usedAt)
			)
		)
		.returning({ id: mfaRecoveryCodes.id });

	if (used) {
		const [userRow] = await s.db.select().from(users).where(eq(users.id, input.userId)).limit(1);
		if (userRow) {
			await recordAudit(s.db, {
				organizationId: null,
				actor: userActor(userRow),
				action: 'auth.mfa_recovery_used',
				meta
			});
		}
		return 'recovery';
	}

	return null;
}

export async function completeMfaLogin(
	s: AppServices,
	input: { challengeToken: string; code: string },
	meta: RequestMeta
): Promise<AuthResult> {
	if (meta.ip) await s.rateLimiter.enforce(RATE_LIMITS.loginByIp, meta.ip);

	const peeked = await peekAuthToken(s.db, input.challengeToken, 'mfa_challenge');
	if (!peeked) {
		throw new UnauthorizedError('Your sign-in session expired. Please sign in again.');
	}

	const verified = await verifyUserMfaCode(s, { userId: peeked.userId, code: input.code }, meta);
	if (!verified) {
		throw new ValidationError(
			{ code: ['Enter a valid 6-digit code or an unused recovery code.'] },
			'Invalid authentication or recovery code.'
		);
	}

	const consumed = await consumeAuthToken(s.db, input.challengeToken, 'mfa_challenge');
	if (!consumed) {
		throw new UnauthorizedError('Your sign-in session expired. Please sign in again.');
	}

	const [user] = await s.db.select().from(users).where(eq(users.id, consumed.userId)).limit(1);
	if (!user) throw new UnauthorizedError('Account not found.');

	const { token, session } = await createSession(s.db, user.id, meta);
	await recordAudit(s.db, {
		organizationId: null,
		actor: userActor(user),
		action: 'auth.login',
		metadata: { mfa: verified },
		meta
	});

	return { user: toSessionUser(user), token, session };
}
