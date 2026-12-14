import { redirect } from '@sveltejs/kit';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { updateProfile } from '$lib/server/services/account';
import { defaultOrganizationSlug } from '$lib/server/services/organizations';
import { profileSchema } from '$lib/validation/auth';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	// Onboarding needs a workspace first; send people back if they skipped ahead.
	if (!(await defaultOrganizationSlug(useServices().db, user.id))) redirect(303, '/onboarding');
};

export const actions: Actions = {
	default: async (event) => {
		const user = requireUser(event);
		const formData = await event.request.formData();
		const parsed = parseForm(profileSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(
			() => updateProfile(useServices(), user, parsed.data, requestMeta(event)),
			formData
		);
		if (isFailure(result)) return result;
		redirect(303, '/onboarding/project');
	}
};
