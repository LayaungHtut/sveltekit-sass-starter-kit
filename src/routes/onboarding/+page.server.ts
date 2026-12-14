import { redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { ROLE_LABELS } from '$lib/authz/roles';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { acceptInvitation, listInvitationsForEmail } from '$lib/server/services/invitations';
import { createOrganization, listUserOrganizations } from '$lib/server/services/organizations';
import { createOrganizationSchema } from '$lib/validation/organizations';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const s = useServices();
	const [organizations, invitations] = await Promise.all([
		listUserOrganizations(s.db, user.id),
		user.emailVerified ? listInvitationsForEmail(s.db, user.email) : Promise.resolve([])
	]);
	return {
		organizations,
		invitations: invitations.map((invitation) => ({
			...invitation,
			role: ROLE_LABELS[invitation.role]
		})),
		appUrl: s.config.appUrl
	};
};

export const actions: Actions = {
	create: async (event) => {
		const user = requireUser(event);
		const s = useServices();
		// With the organizations feature off, everyone has exactly one workspace.
		if (
			!s.config.features.organizations &&
			(await listUserOrganizations(s.db, user.id)).length > 0
		) {
			redirect(303, '/onboarding/profile');
		}
		const formData = await event.request.formData();
		const parsed = parseForm(createOrganizationSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(
			() => createOrganization(s, user, parsed.data, requestMeta(event)),
			formData
		);
		if (isFailure(result)) return result;
		redirect(303, '/onboarding/profile');
	},

	accept: async (event) => {
		const user = requireUser(event);
		const parsed = parseForm(z.object({ id: z.uuid() }), await event.request.formData());
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			acceptInvitation(useServices(), user, { invitationId: parsed.data.id }, requestMeta(event))
		);
		if (isFailure(result)) return result;
		redirect(303, '/onboarding/profile');
	}
};
