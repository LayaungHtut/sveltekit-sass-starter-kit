/**
 * Notification categories. Users choose per category whether they receive in-app and/or email
 * notifications (Settings → Notifications). Add a category here to make it configurable.
 */
export const NOTIFICATION_CATEGORIES = {
	membership: {
		label: 'Team & membership',
		description: 'Invitations, people joining your organizations and changes to your role.',
		defaults: { inApp: true, email: true }
	},
	security: {
		label: 'Security',
		description: 'Password and email changes on your account, and new organization API keys.',
		defaults: { inApp: true, email: true }
	},
	projects: {
		label: 'Project activity',
		description: 'Projects archived or deleted by teammates.',
		defaults: { inApp: true, email: false }
	}
} as const satisfies Record<
	string,
	{ label: string; description: string; defaults: { inApp: boolean; email: boolean } }
>;

export type NotificationCategory = keyof typeof NOTIFICATION_CATEGORIES;

export const NOTIFICATION_CATEGORY_NAMES = Object.keys(
	NOTIFICATION_CATEGORIES
) as NotificationCategory[];

export function isNotificationCategory(value: string): value is NotificationCategory {
	return Object.hasOwn(NOTIFICATION_CATEGORIES, value);
}
