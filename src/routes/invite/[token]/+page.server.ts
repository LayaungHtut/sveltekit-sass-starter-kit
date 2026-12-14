import { redirect } from '@sveltejs/kit';
import { ROLE_LABELS } from '$lib/authz/roles';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, runAction } from '$lib/server/http/forms';
import { requestMeta, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { acceptInvitation, findInvitationByToken } from '$lib/server/services/invitations';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals, setHeaders }) => {
	setHeaders({ 'Referrer-Policy': 'no-referrer' });
	const found = await findInvitationByToken(useServices().db, params.token);
	if (!found) return { invitation: null };
	return {
		invitation: {
			email: found.invitation.email,
			role: ROLE_LABELS[found.invitation.role],
			organizationName: found.organization.name,
			inviterName: found.inviterName,
			expired: found.expired
		},
		signedInAs: locals.user?.email ?? null
	};
};

export const actions: Actions = {
	accept: async (event) => {
		const user = requireUser(event);
		const result = await runAction(() =>
			acceptInvitation(useServices(), user, { token: event.params.token }, requestMeta(event))
		);
		if (isFailure(result)) return result;
		setFlash(event.cookies, {
			type: 'success',
			message: 'Welcome aboard! You joined the organization.'
		});
		redirect(303, `/app/${result.organizationSlug}`);
	}
};
