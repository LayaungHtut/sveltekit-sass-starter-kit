import { requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { defaultOrganizationSlug } from '$lib/server/services/organizations';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async (event) => {
	const user = requireUser(event);
	const s = useServices();
	return {
		user: { name: user.name, email: user.email, emailVerified: user.emailVerified },
		organizationSlug: await defaultOrganizationSlug(s.db, user.id),
		features: s.config.features
	};
};
