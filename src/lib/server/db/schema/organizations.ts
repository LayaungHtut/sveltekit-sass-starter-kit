import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { INVITABLE_ROLES, ROLES } from '../../../authz/roles';
import { users } from './auth';
import { timestamps, timestamptz } from './columns';

export const organizations = pgTable('organizations', {
	id: uuid('id').primaryKey().defaultRandom(),
	name: text('name').notNull(),
	/** URL identifier: /app/<slug>. Unique across the whole installation. */
	slug: text('slug').notNull().unique('organizations_slug_unique'),
	...timestamps
});

export const memberships = pgTable(
	'memberships',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		role: text('role', { enum: ROLES }).notNull(),
		/** Used to send `/app` to the organization the user last worked in. */
		lastAccessedAt: timestamptz('last_accessed_at'),
		...timestamps
	},
	(t) => [
		unique('memberships_org_user_unique').on(t.organizationId, t.userId),
		index('memberships_user_id_idx').on(t.userId),
		check('memberships_role_check', sql`${t.role} in ('owner', 'admin', 'member')`)
	]
);

export const invitations = pgTable(
	'invitations',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		email: text('email').notNull(),
		role: text('role', { enum: INVITABLE_ROLES }).notNull(),
		/** SHA-256 (hex) of the invitation token sent by email. */
		tokenHash: text('token_hash').notNull().unique('invitations_token_hash_unique'),
		invitedByUserId: uuid('invited_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		expiresAt: timestamptz('expires_at').notNull(),
		createdAt: timestamptz('created_at').notNull().defaultNow()
	},
	(t) => [
		// Re-inviting the same address replaces the previous invitation.
		unique('invitations_org_email_unique').on(t.organizationId, t.email),
		index('invitations_email_idx').on(t.email),
		// Foreign-key lookups when a user is deleted (ON DELETE SET NULL).
		index('invitations_invited_by_idx').on(t.invitedByUserId),
		check('invitations_role_check', sql`${t.role} in ('admin', 'member')`)
	]
);
