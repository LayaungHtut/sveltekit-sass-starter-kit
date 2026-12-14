import { and, eq } from 'drizzle-orm';
import type { OAuthProfile } from '$lib/server/auth/oauth';
import { hashPassword } from '$lib/server/auth/password';
import { createSession, toSessionUser, type SessionUser } from '$lib/server/auth/sessions';
import { issueAuthToken } from '$lib/server/auth/tokens';
import { randomToken } from '$lib/server/crypto';
import type { Database } from '$lib/server/db';
import { oauthAccounts, users, type OAuthProviderName } from '$lib/server/db/schema';
import { ConflictError } from '$lib/server/errors';
import { recordAudit } from './audit';
import { findUserByEmail, type LoginOutcome, type UserRecord } from './auth';
import type { AppServices } from './container';
import { isMfaEnabled } from './mfa';
import { userActor, type RequestMeta } from './types';

export interface LinkedOAuthAccount {
	id: string;
	provider: OAuthProviderName;
	email: string | null;
	createdAt: Date;
}

export async function listLinkedOAuthAccounts(
	db: Database,
	userId: string
): Promise<LinkedOAuthAccount[]> {
	return db
		.select({
			id: oauthAccounts.id,
			provider: oauthAccounts.provider,
			email: oauthAccounts.email,
			createdAt: oauthAccounts.createdAt
		})
		.from(oauthAccounts)
		.where(eq(oauthAccounts.userId, userId));
}

export async function unlinkOAuthAccount(
	s: AppServices,
	input: { user: SessionUser; provider: OAuthProviderName },
	meta: RequestMeta
): Promise<boolean> {
	const deleted = await s.db
		.delete(oauthAccounts)
		.where(and(eq(oauthAccounts.userId, input.user.id), eq(oauthAccounts.provider, input.provider)))
		.returning({ id: oauthAccounts.id });
	if (deleted.length === 0) return false;

	await recordAudit(s.db, {
		organizationId: null,
		actor: userActor(input.user),
		action: 'auth.oauth_unlinked',
		metadata: { provider: input.provider },
		meta
	});
	return true;
}

/**
 * Signs in or registers a user from a verified OAuth profile.
 * Existing accounts are linked automatically only when the OAuth provider confirms `emailVerified`.
 */
export async function signInWithOAuth(
	s: AppServices,
	profile: OAuthProfile,
	meta: RequestMeta
): Promise<LoginOutcome> {
	const [linked] = await s.db
		.select()
		.from(oauthAccounts)
		.where(
			and(
				eq(oauthAccounts.provider, profile.provider),
				eq(oauthAccounts.providerAccountId, profile.providerAccountId)
			)
		)
		.limit(1);

	let user: UserRecord | null = null;

	if (linked) {
		const [found] = await s.db.select().from(users).where(eq(users.id, linked.userId)).limit(1);
		user = found ?? null;
	}

	if (!user) {
		const existingByEmail = await findUserByEmail(s.db, profile.email);
		if (existingByEmail) {
			if (!profile.emailVerified) {
				throw new ConflictError(
					'An account with this email already exists. Verify your email with the provider or sign in with your password.'
				);
			}
			user = existingByEmail;
			await s.db.transaction(async (tx) => {
				await tx
					.insert(oauthAccounts)
					.values({
						userId: existingByEmail.id,
						provider: profile.provider,
						providerAccountId: profile.providerAccountId,
						email: profile.email
					})
					.onConflictDoNothing();
				if (!existingByEmail.emailVerifiedAt) {
					await tx
						.update(users)
						.set({ emailVerifiedAt: new Date() })
						.where(eq(users.id, existingByEmail.id));
				}
				await recordAudit(tx, {
					organizationId: null,
					actor: userActor(existingByEmail),
					action: 'auth.oauth_linked',
					metadata: { provider: profile.provider },
					meta
				});
			});
		} else {
			// Provision a new account with a random unguessable password hash.
			const passwordHash = await hashPassword(randomToken(32));
			user = await s.db.transaction(async (tx) => {
				const [created] = await tx
					.insert(users)
					.values({
						email: profile.email,
						name: profile.name,
						passwordHash,
						emailVerifiedAt: profile.emailVerified ? new Date() : null
					})
					.returning();
				await tx.insert(oauthAccounts).values({
					userId: created.id,
					provider: profile.provider,
					providerAccountId: profile.providerAccountId,
					email: profile.email
				});
				await recordAudit(tx, {
					organizationId: null,
					actor: userActor(created),
					action: 'auth.registered',
					metadata: { provider: profile.provider },
					meta
				});
				await recordAudit(tx, {
					organizationId: null,
					actor: userActor(created),
					action: 'auth.oauth_linked',
					metadata: { provider: profile.provider },
					meta
				});
				return created;
			});
		}
	}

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
		action: 'auth.oauth_login',
		metadata: { provider: profile.provider },
		meta
	});
	return { status: 'authenticated', result: { user: toSessionUser(user), token, session } };
}
