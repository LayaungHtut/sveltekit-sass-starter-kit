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
	'email_change'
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
			sql`${t.purpose} in ('email_verification', 'password_reset', 'email_change')`
		)
	]
);
