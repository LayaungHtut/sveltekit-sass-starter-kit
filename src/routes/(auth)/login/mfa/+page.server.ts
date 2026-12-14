import { redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { setSessionCookie } from '$lib/server/auth/cookies';
import { peekAuthToken } from '$lib/server/auth/tokens';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { completeMfaLogin } from '$lib/server/services/mfa';
import { safeRedirectPath } from '$lib/utils/safe-redirect';
import type { Actions, PageServerLoad } from './$types';

const mfaCodeSchema = z.object({
	code: z.string().trim().min(6, 'Enter a 6-digit code or recovery code.').max(32)
});

export const load: PageServerLoad = async ({ cookies, locals, url }) => {
	const redirectTo = safeRedirectPath(url.searchParams.get('redirectTo'));
	if (locals.user) redirect(303, redirectTo);

	const token = cookies.get('sf_mfa_challenge');
	const { db } = useServices();
	if (!token || !(await peekAuthToken(db, token, 'mfa_challenge'))) {
		redirect(303, `/login?redirectTo=${encodeURIComponent(redirectTo)}`);
	}

	return { redirectTo };
};

export const actions: Actions = {
	default: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseForm(mfaCodeSchema, formData);
		if (!parsed.ok) return parsed.failure;

		const challengeToken = event.cookies.get('sf_mfa_challenge') ?? '';
		const s = useServices();
		const result = await runAction(
			() => completeMfaLogin(s, { challengeToken, code: parsed.data.code }, requestMeta(event)),
			formData
		);
		if (isFailure(result)) return result;

		event.cookies.delete('sf_mfa_challenge', { path: '/login/mfa' });
		setSessionCookie(event.cookies, s.config, result.token, result.session.expiresAt);
		redirect(303, safeRedirectPath(formData.get('redirectTo')?.toString()));
	}
};
