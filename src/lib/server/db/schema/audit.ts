import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { apiKeys } from './api-keys';
import { users } from './auth';
import { timestamptz } from './columns';
import { organizations } from './organizations';

export const AUDIT_ACTOR_TYPES = ['user', 'api_key', 'system'] as const;
export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];

/**
 * Append-only audit trail. Rows with `organization_id` belong to that organization's audit log;
 * rows without one form the user's personal security log (sign-ins, password changes, …).
 * Metadata is redacted before it is written — see src/lib/server/services/audit.ts.
 */
export const auditLogs = pgTable(
	'audit_logs',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		organizationId: uuid('organization_id').references(() => organizations.id, {
			onDelete: 'cascade'
		}),
		actorType: text('actor_type', { enum: AUDIT_ACTOR_TYPES }).notNull(),
		actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
		actorApiKeyId: uuid('actor_api_key_id').references(() => apiKeys.id, {
			onDelete: 'set null'
		}),
		/** Display snapshot of the actor, kept when the actor is deleted. */
		actorLabel: text('actor_label').notNull(),
		action: text('action').notNull(),
		resourceType: text('resource_type'),
		resourceId: text('resource_id'),
		metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
		ipAddress: text('ip_address'),
		userAgent: text('user_agent'),
		createdAt: timestamptz('created_at').notNull().defaultNow()
	},
	(t) => [
		index('audit_logs_org_created_idx').on(t.organizationId, t.createdAt.desc()),
		index('audit_logs_actor_created_idx').on(t.actorUserId, t.createdAt.desc()),
		index('audit_logs_org_action_idx').on(t.organizationId, t.action),
		// Deleting an organization deletes its API keys, and each deleted key sets
		// actor_api_key_id to NULL here. Without this index that is a full scan of the audit log
		// per key. Partial: most entries are not made by API keys.
		index('audit_logs_actor_api_key_idx')
			.on(t.actorApiKeyId)
			.where(sql`${t.actorApiKeyId} is not null`),
		check('audit_logs_actor_type_check', sql`${t.actorType} in ('user', 'api_key', 'system')`)
	]
);
