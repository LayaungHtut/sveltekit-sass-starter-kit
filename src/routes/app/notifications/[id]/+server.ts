import { error, redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { notifications } from '$lib/server/db/schema';
import { requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { markNotificationRead } from '$lib/server/services/notifications';
import { safeRedirectPath } from '$lib/utils/safe-redirect';
import type { RequestHandler } from './$types';

/** Opens a notification: marks it read and follows its (internal-only) link. */
export const GET: RequestHandler = async (event) => {
	const user = requireUser(event);
	const { db } = useServices();
	if (!/^[0-9a-f-]{36}$/i.test(event.params.id)) error(404, 'Not found');
	const [notification] = await db
		.select({ link: notifications.link })
		.from(notifications)
		.where(and(eq(notifications.id, event.params.id), eq(notifications.userId, user.id)));
	if (!notification) error(404, 'Not found');
	await markNotificationRead(db, user.id, event.params.id);
	redirect(303, safeRedirectPath(notification.link, '/app/notifications'));
};
