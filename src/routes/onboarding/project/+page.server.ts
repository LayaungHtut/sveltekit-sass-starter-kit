import { redirect, type RequestEvent } from '@sveltejs/kit';
import { hasPermission } from '$lib/authz/permissions';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { completeOnboarding } from '$lib/server/services/auth';
import { defaultOrganizationSlug, findMembershipBySlug } from '$lib/server/services/organizations';
import { createProject } from '$lib/server/services/projects';
import { userActor } from '$lib/server/services/types';
import { createProjectSchema } from '$lib/validation/projects';
import type { Actions, PageServerLoad } from './$types';

async function workspace(event: RequestEvent) {
	const user = requireUser(event);
	const { db } = useServices();
	const slug = await defaultOrganizationSlug(db, user.id);
	const membership = slug ? await findMembershipBySlug(db, user.id, slug) : null;
	if (!membership) redirect(303, '/onboarding');
	return { user, membership };
}

export const load: PageServerLoad = async (event) => {
	const { membership } = await workspace(event);
	return {
		organizationName: membership.organization.name,
		canCreate: hasPermission(membership.membership.role, 'project:create')
	};
};

export const actions: Actions = {
	create: async (event) => {
		const { user, membership } = await workspace(event);
		if (!hasPermission(membership.membership.role, 'project:create'))
			redirect(303, `/app/${membership.organization.slug}`);
		const formData = await event.request.formData();
		const parsed = parseForm(createProjectSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const s = useServices();
		const result = await runAction(
			() =>
				createProject(
					s,
					{ organizationId: membership.organization.id, actor: userActor(user) },
					parsed.data,
					requestMeta(event)
				),
			formData
		);
		if (isFailure(result)) return result;
		await completeOnboarding(s.db, user.id);
		setFlash(event.cookies, {
			type: 'success',
			message: 'You’re all set. Welcome to your dashboard!'
		});
		redirect(303, `/app/${membership.organization.slug}`);
	},

	skip: async (event) => {
		const { user, membership } = await workspace(event);
		await completeOnboarding(useServices().db, user.id);
		redirect(303, `/app/${membership.organization.slug}`);
	}
};
