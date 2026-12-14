import { redirect } from '@sveltejs/kit';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireOrgContext } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { createProject } from '$lib/server/services/projects';
import { createProjectSchema } from '$lib/validation/projects';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	await requireOrgContext(event, 'project:create');
};

export const actions: Actions = {
	default: async (event) => {
		// Actions do not run layout loads: the guard here is what protects this endpoint.
		const ctx = await requireOrgContext(event, 'project:create');
		const formData = await event.request.formData();
		const parsed = parseForm(createProjectSchema, formData);
		if (!parsed.ok) return parsed.failure;

		const result = await runAction(
			() =>
				createProject(
					useServices(),
					{ organizationId: ctx.organization.id, actor: ctx.actor },
					parsed.data,
					requestMeta(event)
				),
			formData
		);
		if (isFailure(result)) return result;

		setFlash(event.cookies, { type: 'success', message: `Project “${result.name}” created.` });
		redirect(303, `/app/${ctx.organization.slug}/projects/${result.id}`);
	}
};
