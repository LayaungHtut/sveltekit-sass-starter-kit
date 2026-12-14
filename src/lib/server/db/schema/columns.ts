import { timestamp } from 'drizzle-orm/pg-core';

/** A `timestamptz` column mapped to a JS `Date`. */
export function timestamptz(name: string) {
	return timestamp(name, { withTimezone: true, mode: 'date' });
}

/** Standard `created_at` / `updated_at` pair. `updated_at` is bumped by Drizzle on every update. */
export const timestamps = {
	createdAt: timestamptz('created_at').notNull().defaultNow(),
	updatedAt: timestamptz('updated_at')
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date())
};
