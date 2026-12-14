import { redirect } from '@sveltejs/kit';
import { setSessionCookie } from '$lib/server/auth/cookies';
import { peekAuthToken } from '$lib/server/auth/tokens';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { resetPassword } from '$lib/server/services/auth';
import { homePath } from '$lib/server/services/organizations';
import { resetPasswordSchema } from '$lib/validation/auth';
import { PASSWORD_MIN_LENGTH } from '$lib/validation/common';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, setHeaders }) => {
	// The token is in the URL: never leak it to other sites through the Referer header.
	setHeaders({ 'Referrer-Policy': 'no-referrer' });
	const token = await peekAuthToken(useServices().db, params.token, 'password_reset');
	return {
		valid: token !== null,
		email: token?.email ?? null,
		passwordMinLength: PASSWORD_MIN_LENGTH
	};
};

export const actions: Actions = {
	default: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseForm(resetPasswordSchema, formData);
		if (!parsed.ok) return parsed.failure;

		const s = useServices();
		const result = await runAction(
			() =>
				resetPassword(
					s,
					{ token: event.params.token, password: parsed.data.password },
					requestMeta(event)
				),
			formData
		);
		if (isFailure(result)) return result;

		setSessionCookie(event.cookies, s.config, result.token, result.session.expiresAt);
		setFlash(event.cookies, {
			type: 'success',
			message: 'Your password was reset. Other devices have been signed out.'
		});
		redirect(303, await homePath(s.db, result.user.id));
	}
};
