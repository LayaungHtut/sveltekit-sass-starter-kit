import { index, integer, pgTable, text } from 'drizzle-orm/pg-core';
import { timestamptz } from './columns';

/** Fixed-window counters for the PostgreSQL rate-limit store. */
export const rateLimits = pgTable(
	'rate_limits',
	{
		key: text('key').primaryKey(),
		count: integer('count').notNull(),
		resetAt: timestamptz('reset_at').notNull()
	},
	(t) => [index('rate_limits_reset_at_idx').on(t.resetAt)]
);
