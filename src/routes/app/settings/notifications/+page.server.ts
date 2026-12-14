import { NOTIFICATION_CATEGORIES, NOTIFICATION_CATEGORY_NAMES } from '$lib/config/notifications';
import { requireFeature, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import {
	getPreferences,
	updatePreferences,
	type DeliveryPreference
} from '$lib/server/services/notifications';
import type { NotificationCategory } from '$lib/config/notifications';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	requireFeature('notifications');
	const user = requireUser(event);
	const preferences = await getPreferences(useServices().db, user.id);
	return {
		categories: NOTIFICATION_CATEGORY_NAMES.map((name) => ({
			name,
			label: NOTIFICATION_CATEGORIES[name].label,
			description: NOTIFICATION_CATEGORIES[name].description,
			...preferences[name]
		}))
	};
};

export const actions: Actions = {
	default: async (event) => {
		requireFeature('notifications');
		const user = requireUser(event);
		const formData = await event.request.formData();
		// Checkboxes are only submitted when checked; everything else is "off".
		const preferences = Object.fromEntries(
			NOTIFICATION_CATEGORY_NAMES.map((name) => [
				name,
				{ inApp: formData.has(`${name}.inApp`), email: formData.has(`${name}.email`) }
			])
		) as Record<NotificationCategory, DeliveryPreference>;
		await updatePreferences(useServices().db, user.id, preferences);
		return { message: 'Notification preferences saved.' };
	}
};
