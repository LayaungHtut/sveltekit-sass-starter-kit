import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { timestamps, timestamptz } from './columns';

export const JOB_STATUSES = ['pending', 'running', 'completed', 'failed'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

/**
 * PostgreSQL-backed background job queue.
 * Workers claim due rows atomically with `FOR UPDATE SKIP LOCKED`.
 */
export const backgroundJobs = pgTable(
	'background_jobs',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		type: text('type').notNull(),
		payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
		status: text('status', { enum: JOB_STATUSES }).notNull().default('pending'),
		attempts: integer('attempts').notNull().default(0),
		maxAttempts: integer('max_attempts').notNull().default(3),
		runAt: timestamptz('run_at').notNull().defaultNow(),
		lockedAt: timestamptz('locked_at'),
		completedAt: timestamptz('completed_at'),
		lastError: text('last_error'),
		...timestamps
	},
	(t) => [
		index('background_jobs_pending_idx').on(t.status, t.runAt),
		index('background_jobs_type_idx').on(t.type),
		check(
			'background_jobs_status_check',
			sql`${t.status} in ('pending', 'running', 'completed', 'failed')`
		)
	]
);
