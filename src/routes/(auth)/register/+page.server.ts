import { redirect } from '@sveltejs/kit';
import { setSessionCookie } from '$lib/server/auth/cookies';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { registerUser } from '$lib/server/services/auth';
import { safeRedirectPath } from '$lib/utils/safe-redirect';
import { registerSchema } from '$lib/validation/auth';
import { PASSWORD_MIN_LENGTH } from '$lib/validation/common';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.user) redirect(303, '/app');
	return {
		email: url.searchParams.get('email') ?? '',
		redirectTo: url.searchParams.has('redirectTo')
			? safeRedirectPath(url.searchParams.get('redirectTo'))
			: null,
		passwordMinLength: PASSWORD_MIN_LENGTH
	};
};

export const actions: Actions = {
	default: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseForm(registerSchema, formData);
		if (!parsed.ok) return parsed.failure;

		const s = useServices();
		const result = await runAction(
			() => registerUser(s, parsed.data, requestMeta(event)),
			formData
		);
		if (isFailure(result)) return result;

		setSessionCookie(event.cookies, s.config, result.token, result.session.expiresAt);
		setFlash(
			event.cookies,
			result.verificationEmailSent
				? {
						type: 'success',
						message: `Welcome! We sent a verification link to ${result.user.email}.`
					}
				: {
						type: 'error',
						message:
							'Your account was created, but the verification email could not be sent. You can resend it later.'
					}
		);

		const redirectTo = formData.get('redirectTo')?.toString();
		// Invitation links send people back to the invitation; everyone else starts onboarding.
		redirect(303, redirectTo ? safeRedirectPath(redirectTo, '/onboarding') : '/onboarding');
	}
};
