import { error, redirect } from '@sveltejs/kit';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { createOrganization, listUserOrganizations } from '$lib/server/services/organizations';
import { createOrganizationSchema } from '$lib/validation/organizations';
import type { Actions, PageServerLoad } from './$types';
import type { RequestEvent } from '@sveltejs/kit';

/** With the organizations feature off, each user has exactly one (personal) workspace. */
async function assertCanCreate(event: RequestEvent) {
	const user = requireUser(event);
	const s = useServices();
	if (!s.config.features.organizations && (await listUserOrganizations(s.db, user.id)).length > 0) {
		error(404, 'Not found');
	}
	return user;
}

export const load: PageServerLoad = async (event) => {
	await assertCanCreate(event);
	return { appUrl: useServices().config.appUrl };
};

export const actions: Actions = {
	default: async (event) => {
		const user = await assertCanCreate(event);
		const formData = await event.request.formData();
		const parsed = parseForm(createOrganizationSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(
			() => createOrganization(useServices(), user, parsed.data, requestMeta(event)),
			formData
		);
		if (isFailure(result)) return result;
		setFlash(event.cookies, { type: 'success', message: `${result.name} is ready.` });
		redirect(303, `/app/${result.slug}`);
	}
};
