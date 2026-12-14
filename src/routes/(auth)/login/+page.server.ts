import { redirect } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '$lib/config/demo';
import { setSessionCookie } from '$lib/server/auth/cookies';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { loginOrChallenge } from '$lib/server/services/auth';
import { safeRedirectPath } from '$lib/utils/safe-redirect';
import { loginSchema } from '$lib/validation/auth';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const redirectTo = safeRedirectPath(url.searchParams.get('redirectTo'));
	if (locals.user) redirect(303, redirectTo);
	const { config } = useServices();
	return {
		redirectTo,
		oauthProviders: {
			google: Boolean(config.oauth.google),
			github: Boolean(config.oauth.github)
		},
		// Seed accounts are listed under `npm run dev` to make local exploration quick — never by a
		// built server, even one misconfigured with APP_ENV=development.
		demo: dev && !config.isProduction ? { accounts: DEMO_ACCOUNTS, password: DEMO_PASSWORD } : null
	};
};

export const actions: Actions = {
	default: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseForm(loginSchema, formData);
		if (!parsed.ok) return parsed.failure;

		const s = useServices();
		const outcome = await runAction(
			() => loginOrChallenge(s, parsed.data, requestMeta(event)),
			formData
		);
		if (isFailure(outcome)) return outcome;

		const redirectTo = safeRedirectPath(formData.get('redirectTo')?.toString());
		if (outcome.status === 'mfa_required') {
			event.cookies.set('sf_mfa_challenge', outcome.challengeToken, {
				path: '/login/mfa',
				httpOnly: true,
				sameSite: 'lax',
				secure: s.config.isProduction,
				maxAge: 5 * 60
			});
			redirect(303, `/login/mfa?redirectTo=${encodeURIComponent(redirectTo)}`);
		}

		setSessionCookie(
			event.cookies,
			s.config,
			outcome.result.token,
			outcome.result.session.expiresAt
		);
		redirect(303, redirectTo);
	}
};
