import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { timestamps, timestamptz } from './columns';

export const users = pgTable(
	'users',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		/** Always stored trimmed and lower-cased (enforced by a check constraint). */
		email: text('email').notNull(),
		emailVerifiedAt: timestamptz('email_verified_at'),
		name: text('name').notNull(),
		/** scrypt hash in the self-describing format produced by `hashPassword()`. */
		passwordHash: text('password_hash').notNull(),
		/** Storage key of the uploaded avatar, if any. */
		avatarKey: text('avatar_key'),
		onboardingCompletedAt: timestamptz('onboarding_completed_at'),
		...timestamps
	},
	(t) => [
		uniqueIndex('users_email_unique').on(t.email),
		check('users_email_normalized', sql`${t.email} = lower(btrim(${t.email}))`)
	]
);

export const sessions = pgTable(
	'sessions',
	{
		/** SHA-256 (hex) of the session token. The raw token only ever exists in the cookie. */
		id: text('id').primaryKey(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: timestamptz('expires_at').notNull(),
		lastSeenAt: timestamptz('last_seen_at').notNull().defaultNow(),
		ipAddress: text('ip_address'),
		userAgent: text('user_agent'),
		createdAt: timestamptz('created_at').notNull().defaultNow()
	},
	(t) => [
		index('sessions_user_id_idx').on(t.userId),
		index('sessions_expires_at_idx').on(t.expiresAt)
	]
);

export const AUTH_TOKEN_PURPOSES = [
	'email_verification',
	'password_reset',
	'email_change',
	'mfa_challenge'
] as const;
export type AuthTokenPurpose = (typeof AUTH_TOKEN_PURPOSES)[number];

/** Single-use, expiring tokens delivered by email. Only a SHA-256 hash is stored. */
export const authTokens = pgTable(
	'auth_tokens',
	{
		id: text('id').primaryKey(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		purpose: text('purpose', { enum: AUTH_TOKEN_PURPOSES }).notNull(),
		/** The address the token was sent to (the new address for `email_change`). */
		email: text('email').notNull(),
		expiresAt: timestamptz('expires_at').notNull(),
		createdAt: timestamptz('created_at').notNull().defaultNow()
	},
	(t) => [
		index('auth_tokens_user_purpose_idx').on(t.userId, t.purpose),
		index('auth_tokens_expires_at_idx').on(t.expiresAt),
		check(
			'auth_tokens_purpose_check',
			sql`${t.purpose} in ('email_verification', 'password_reset', 'email_change', 'mfa_challenge')`
		)
	]
);

/** TOTP multi-factor authentication enrollment per user. `enabledAt` is null until verified. */
export const userMfa = pgTable('user_mfa', {
	userId: uuid('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	/** Base32 TOTP secret (or `enc:`-prefixed AES-256-GCM ciphertext when MFA_ENCRYPTION_KEY is set). */
	secret: text('secret').notNull(),
	enabledAt: timestamptz('enabled_at'),
	...timestamps
});

/** Single-use MFA recovery codes stored as SHA-256 hashes. */
export const mfaRecoveryCodes = pgTable(
	'mfa_recovery_codes',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		codeHash: text('code_hash').notNull(),
		usedAt: timestamptz('used_at'),
		createdAt: timestamptz('created_at').notNull().defaultNow()
	},
	(t) => [index('mfa_recovery_codes_user_id_idx').on(t.userId)]
);

export const OAUTH_PROVIDERS = ['google', 'github'] as const;
export type OAuthProviderName = (typeof OAUTH_PROVIDERS)[number];

/** External OAuth/social identities linked to a local user account. */
export const oauthAccounts = pgTable(
	'oauth_accounts',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		provider: text('provider', { enum: OAUTH_PROVIDERS }).notNull(),
		providerAccountId: text('provider_account_id').notNull(),
		email: text('email'),
		createdAt: timestamptz('created_at').notNull().defaultNow()
	},
	(t) => [
		uniqueIndex('oauth_accounts_provider_account_unique').on(t.provider, t.providerAccountId),
		index('oauth_accounts_user_id_idx').on(t.userId),
		check('oauth_accounts_provider_check', sql`${t.provider} in ('google', 'github')`)
	]
);
