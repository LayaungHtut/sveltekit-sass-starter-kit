import { and, count, desc, eq, inArray, isNull, lt, type SQL } from 'drizzle-orm';
import {
	NOTIFICATION_CATEGORIES,
	NOTIFICATION_CATEGORY_NAMES,
	type NotificationCategory
} from '$lib/config/notifications';
import type { Database } from '$lib/server/db';
import { notificationPreferences, notifications, users } from '$lib/server/db/schema';
import { errorDetails } from '$lib/server/logger';
import { pageOffset, paginated, type Paginated } from '$lib/utils/pagination';
import type { AppServices } from './container';

export interface NotifyInput {
	organizationId?: string | null;
	category: NotificationCategory;
	/** Machine-readable type, e.g. "member.role_changed". */
	type: string;
	title: string;
	body?: string;
	/** Internal path only ("/app/acme/members"). External URLs are rejected. */
	link?: string | null;
}

type NotifyServices = Pick<AppServices, 'db' | 'email' | 'config' | 'logger'> & {
	realtime?: AppServices['realtime'];
};

export interface DeliveryPreference {
	inApp: boolean;
	email: boolean;
}

/**
 * Sends a notification to each user according to their preferences: an in-app notification
 * (when the notifications feature is enabled) and/or an email (only to verified addresses).
 * Call it *after* the transaction that caused the event has committed. Email failures are
 * logged, never thrown — the triggering action already succeeded.
 */
export async function notifyUsers(
	s: NotifyServices,
	userIds: string[],
	input: NotifyInput
): Promise<void> {
	const uniqueIds = [...new Set(userIds)];
	if (uniqueIds.length === 0) return;
	const link = input.link && isInternalPath(input.link) ? input.link : null;

	const recipients = await s.db
		.select({
			id: users.id,
			email: users.email,
			name: users.name,
			emailVerifiedAt: users.emailVerifiedAt
		})
		.from(users)
		.where(inArray(users.id, uniqueIds));
	const preferences = await getPreferencesForUsers(s.db, uniqueIds, input.category);

	const inAppRows = recipients
		.filter((user) => s.config.features.notifications && preferences.get(user.id)?.inApp)
		.map((user) => ({
			userId: user.id,
			organizationId: input.organizationId ?? null,
			category: input.category,
			type: input.type,
			title: input.title,
			body: input.body ?? '',
			link
		}));
	if (inAppRows.length > 0) {
		await s.db.insert(notifications).values(inAppRows);
		const nowIso = new Date().toISOString();
		for (const row of inAppRows) {
			s.realtime?.publish(row.userId, {
				type: 'notification',
				title: row.title,
				body: row.body,
				link: row.link,
				category: row.category,
				createdAt: nowIso
			});
		}
	}

	const emailRecipients = recipients.filter(
		(user) => user.emailVerifiedAt && preferences.get(user.id)?.email
	);
	await Promise.all(
		emailRecipients.map(async (user) => {
			try {
				await s.email.sendNotificationEmail(user.email, {
					name: user.name,
					title: input.title,
					body: input.body ?? '',
					url: link ? `${s.config.appUrl}${link}` : null
				});
			} catch (error) {
				s.logger.warn('Notification email failed', {
					type: input.type,
					error: errorDetails(error)
				});
			}
		})
	);
}

export function notifyUser(s: NotifyServices, userId: string, input: NotifyInput): Promise<void> {
	return notifyUsers(s, [userId], input);
}

function isInternalPath(path: string): boolean {
	return path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\');
}

async function getPreferencesForUsers(
	db: Database,
	userIds: string[],
	category: NotificationCategory
): Promise<Map<string, DeliveryPreference>> {
	const rows = await db
		.select()
		.from(notificationPreferences)
		.where(
			and(
				inArray(notificationPreferences.userId, userIds),
				eq(notificationPreferences.category, category)
			)
		);
	const defaults = NOTIFICATION_CATEGORIES[category].defaults;
	const result = new Map<string, DeliveryPreference>(userIds.map((id) => [id, { ...defaults }]));
	for (const row of rows) result.set(row.userId, { inApp: row.inApp, email: row.email });
	return result;
}

export async function getPreferences(
	db: Database,
	userId: string
): Promise<Record<NotificationCategory, DeliveryPreference>> {
	const rows = await db
		.select()
		.from(notificationPreferences)
		.where(eq(notificationPreferences.userId, userId));
	const result = {} as Record<NotificationCategory, DeliveryPreference>;
	for (const category of NOTIFICATION_CATEGORY_NAMES) {
		const row = rows.find((r) => r.category === category);
		result[category] = row
			? { inApp: row.inApp, email: row.email }
			: { ...NOTIFICATION_CATEGORIES[category].defaults };
	}
	return result;
}

export async function updatePreferences(
	db: Database,
	userId: string,
	preferences: Record<NotificationCategory, DeliveryPreference>
): Promise<void> {
	await db.transaction(async (tx) => {
		for (const category of NOTIFICATION_CATEGORY_NAMES) {
			const value = preferences[category];
			await tx
				.insert(notificationPreferences)
				.values({ userId, category, inApp: value.inApp, email: value.email })
				.onConflictDoUpdate({
					target: [notificationPreferences.userId, notificationPreferences.category],
					set: { inApp: value.inApp, email: value.email }
				});
		}
	});
}

export type NotificationRow = typeof notifications.$inferSelect;

export async function listNotifications(
	db: Database,
	userId: string,
	options: { filter: 'all' | 'unread'; page: number; pageSize: number }
): Promise<Paginated<NotificationRow>> {
	const conditions: SQL[] = [eq(notifications.userId, userId)];
	if (options.filter === 'unread') conditions.push(isNull(notifications.readAt));
	const where = and(...conditions);
	const { limit, offset } = pageOffset(options.page, options.pageSize);
	const [items, [{ total }]] = await Promise.all([
		db
			.select()
			.from(notifications)
			.where(where)
			.orderBy(desc(notifications.createdAt), desc(notifications.id))
			.limit(limit)
			.offset(offset),
		db.select({ total: count() }).from(notifications).where(where)
	]);
	return paginated(items, total, options.page, limit);
}

export async function recentNotifications(db: Database, userId: string, limit = 6) {
	return db
		.select()
		.from(notifications)
		.where(eq(notifications.userId, userId))
		.orderBy(desc(notifications.createdAt), desc(notifications.id))
		.limit(limit);
}

export async function countUnread(db: Database, userId: string): Promise<number> {
	const [{ total }] = await db
		.select({ total: count() })
		.from(notifications)
		.where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
	return total;
}

/** Scoped to the owner: a user can never mark someone else's notification. */
export async function markNotificationRead(
	db: Database,
	userId: string,
	notificationId: string
): Promise<boolean> {
	const updated = await db
		.update(notifications)
		.set({ readAt: new Date() })
		.where(
			and(
				eq(notifications.id, notificationId),
				eq(notifications.userId, userId),
				isNull(notifications.readAt)
			)
		)
		.returning({ id: notifications.id });
	return updated.length > 0;
}

export async function markAllNotificationsRead(db: Database, userId: string): Promise<number> {
	const updated = await db
		.update(notifications)
		.set({ readAt: new Date() })
		.where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
		.returning({ id: notifications.id });
	return updated.length;
}

/** Retention: removes read notifications older than `days`. */
export async function deleteOldReadNotifications(db: Database, days = 90): Promise<number> {
	const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
	const deleted = await db
		.delete(notifications)
		.where(lt(notifications.readAt, cutoff))
		.returning({ id: notifications.id });
	return deleted.length;
}
