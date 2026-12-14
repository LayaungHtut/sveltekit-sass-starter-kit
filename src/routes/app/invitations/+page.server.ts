import { redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { ROLE_LABELS } from '$lib/authz/roles';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import {
	acceptInvitation,
	declineInvitation,
	listInvitationsForEmail
} from '$lib/server/services/invitations';
import type { Actions, PageServerLoad } from './$types';

const idSchema = z.object({ id: z.uuid() });

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	// Invitations are matched by email address, so only a verified address may see them.
	const invitations = user.emailVerified
		? await listInvitationsForEmail(useServices().db, user.email)
		: [];
	return {
		invitations: invitations.map((invitation) => ({
			...invitation,
			role: ROLE_LABELS[invitation.role]
		}))
	};
};

export const actions: Actions = {
	accept: async (event) => {
		const user = requireUser(event);
		const parsed = parseForm(idSchema, await event.request.formData());
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			acceptInvitation(useServices(), user, { invitationId: parsed.data.id }, requestMeta(event))
		);
		if (isFailure(result)) return result;
		setFlash(event.cookies, { type: 'success', message: 'Invitation accepted.' });
		redirect(303, `/app/${result.organizationSlug}`);
	},
	decline: async (event) => {
		const user = requireUser(event);
		const parsed = parseForm(idSchema, await event.request.formData());
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			declineInvitation(useServices(), user, parsed.data.id, requestMeta(event))
		);
		if (isFailure(result)) return result;
		return { message: 'Invitation declined.' };
	}
};
