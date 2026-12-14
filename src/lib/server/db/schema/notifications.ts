import { boolean, index, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core';
import type { NotificationCategory } from '../../../config/notifications';
import { users } from './auth';
import { timestamptz } from './columns';
import { organizations } from './organizations';

export const notifications = pgTable(
	'notifications',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		organizationId: uuid('organization_id').references(() => organizations.id, {
			onDelete: 'cascade'
		}),
		category: text('category').$type<NotificationCategory>().notNull(),
		type: text('type').notNull(),
		title: text('title').notNull(),
		body: text('body').notNull().default(''),
		/** Internal path (always starting with "/") the notification links to. */
		link: text('link'),
		readAt: timestamptz('read_at'),
		createdAt: timestamptz('created_at').notNull().defaultNow()
	},
	(t) => [
		index('notifications_user_created_idx').on(t.userId, t.createdAt.desc()),
		index('notifications_user_read_idx').on(t.userId, t.readAt),
		// Foreign-key lookups when an organization is deleted (ON DELETE CASCADE).
		index('notifications_org_idx').on(t.organizationId)
	]
);

/** Per-category delivery preferences. A missing row means "use the category defaults". */
export const notificationPreferences = pgTable(
	'notification_preferences',
	{
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		category: text('category').$type<NotificationCategory>().notNull(),
		inApp: boolean('in_app').notNull(),
		email: boolean('email').notNull(),
		updatedAt: timestamptz('updated_at')
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(t) => [primaryKey({ name: 'notification_preferences_pk', columns: [t.userId, t.category] })]
);
