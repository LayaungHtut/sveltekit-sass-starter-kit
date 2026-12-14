import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { timestamps, timestamptz } from './columns';
import { organizations } from './organizations';

export const PROJECT_STATUSES = ['active', 'archived'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

/**
 * Example tenant-owned resource. Copy this table (and src/lib/server/services/projects.ts)
 * when adding your own domain model: every row carries `organization_id`, and every query
 * filters on it.
 */
export const projects = pgTable(
	'projects',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		description: text('description').notNull().default(''),
		status: text('status', { enum: PROJECT_STATUSES }).notNull().default('active'),
		archivedAt: timestamptz('archived_at'),
		/** Optimistic-concurrency counter, incremented on every update. */
		version: integer('version').notNull().default(1),
		createdByUserId: uuid('created_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		...timestamps
	},
	(t) => [
		index('projects_org_status_updated_idx').on(t.organizationId, t.status, t.updatedAt),
		index('projects_org_created_idx').on(t.organizationId, t.createdAt),
		// Foreign-key lookups when a user is deleted (ON DELETE SET NULL).
		index('projects_created_by_idx').on(t.createdByUserId),
		check('projects_status_check', sql`${t.status} in ('active', 'archived')`)
	]
);
