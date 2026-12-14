import { redirect } from '@sveltejs/kit';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireOrgContext } from '$lib/server/http/guards';
import { ValidationError } from '$lib/server/errors';
import { useServices } from '$lib/server/runtime';
import {
	deleteOrganization,
	homePath,
	updateOrganization
} from '$lib/server/services/organizations';
import { deleteOrganizationSchema, updateOrganizationSchema } from '$lib/validation/organizations';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	await requireOrgContext(event, 'organization:read');
	return { appUrl: useServices().config.appUrl };
};

export const actions: Actions = {
	update: async (event) => {
		const ctx = await requireOrgContext(event, 'organization:update');
		const formData = await event.request.formData();
		const parsed = parseForm(updateOrganizationSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(
			() => updateOrganization(useServices(), ctx, parsed.data, requestMeta(event)),
			formData
		);
		if (isFailure(result)) return result;
		if (result.slug !== ctx.organization.slug) {
			setFlash(event.cookies, {
				type: 'success',
				message: 'Organization updated. Its URL has changed.'
			});
			redirect(303, `/app/${result.slug}/settings`);
		}
		return { message: 'Organization updated.' };
	},

	delete: async (event) => {
		const ctx = await requireOrgContext(event, 'organization:delete');
		const formData = await event.request.formData();
		const parsed = parseForm(deleteOrganizationSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(async () => {
			if (parsed.data.confirmation !== ctx.organization.slug) {
				throw new ValidationError({ confirmation: [`Type ${ctx.organization.slug} to confirm.`] });
			}
			await deleteOrganization(useServices(), ctx, requestMeta(event));
		}, formData);
		if (isFailure(result)) return result;
		setFlash(event.cookies, { type: 'success', message: `${ctx.organization.name} was deleted.` });
		redirect(303, await homePath(useServices().db, ctx.user.id));
	}
};
