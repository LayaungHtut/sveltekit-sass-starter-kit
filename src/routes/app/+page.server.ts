import { redirect } from '@sveltejs/kit';
import { requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { defaultOrganizationSlug } from '$lib/server/services/organizations';
import type { PageServerLoad } from './$types';

/** `/app` opens the organization used most recently, or onboarding for new users. */
export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const slug = await defaultOrganizationSlug(useServices().db, user.id);
	redirect(303, slug ? `/app/${slug}` : '/onboarding');
};
