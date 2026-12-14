import { index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import type { ApiScope } from '../../../authz/api-scopes';
import { users } from './auth';
import { timestamptz } from './columns';
import { organizations } from './organizations';

/** Organization-owned API keys. Only a SHA-256 hash of the secret is stored. */
export const apiKeys = pgTable(
	'api_keys',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		createdByUserId: uuid('created_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		name: text('name').notNull(),
		/** First characters of the key, safe to display (e.g. "sfk_3f9a2c1b"). */
		keyPrefix: text('key_prefix').notNull(),
		keyHash: text('key_hash').notNull().unique('api_keys_key_hash_unique'),
		scopes: text('scopes').array().$type<ApiScope[]>().notNull(),
		expiresAt: timestamptz('expires_at'),
		lastUsedAt: timestamptz('last_used_at'),
		revokedAt: timestamptz('revoked_at'),
		createdAt: timestamptz('created_at').notNull().defaultNow()
	},
	(t) => [
		index('api_keys_org_idx').on(t.organizationId),
		// Foreign-key lookups when a user is deleted (ON DELETE SET NULL).
		index('api_keys_created_by_idx').on(t.createdByUserId)
	]
);
