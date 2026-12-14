import { z } from 'zod';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requireFeature, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import {
	listNotifications,
	markAllNotificationsRead,
	markNotificationRead
} from '$lib/server/services/notifications';
import type { Actions, PageServerLoad } from './$types';

const querySchema = z.object({
	filter: z.enum(['all', 'unread']).catch('all').default('all'),
	page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1)
});

export const load: PageServerLoad = async (event) => {
	requireFeature('notifications');
	const user = requireUser(event);
	const query = querySchema.parse(Object.fromEntries(event.url.searchParams));
	const notifications = await listNotifications(useServices().db, user.id, {
		...query,
		pageSize: 20
	});
	return { notifications, query };
};

export const actions: Actions = {
	markRead: async (event) => {
		const user = requireUser(event);
		const parsed = parseForm(z.object({ id: z.uuid() }), await event.request.formData());
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			markNotificationRead(useServices().db, user.id, parsed.data.id)
		);
		if (isFailure(result)) return result;
		return {};
	},
	markAllRead: async (event) => {
		const user = requireUser(event);
		const count = await markAllNotificationsRead(useServices().db, user.id);
		return {
			message: count === 0 ? 'Nothing to mark as read.' : `Marked ${count} notification(s) as read.`
		};
	}
};
