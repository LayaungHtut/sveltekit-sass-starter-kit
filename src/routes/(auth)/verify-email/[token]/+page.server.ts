import { redirect } from '@sveltejs/kit';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, runAction } from '$lib/server/http/forms';
import { requestMeta } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { verifyEmail } from '$lib/server/services/auth';
import { homePath } from '$lib/server/services/organizations';
import type { Actions, PageServerLoad } from './$types';

// Verification happens on POST (a button click), not on GET, so link scanners in email
// clients that pre-fetch URLs cannot consume the token.
export const load: PageServerLoad = ({ setHeaders }) => {
	setHeaders({ 'Referrer-Policy': 'no-referrer' });
};

export const actions: Actions = {
	default: async (event) => {
		const result = await runAction(() =>
			verifyEmail(useServices(), event.params.token, requestMeta(event))
		);
		if (isFailure(result)) return result;
		setFlash(event.cookies, { type: 'success', message: 'Your email address is verified.' });
		redirect(
			303,
			event.locals.user ? await homePath(useServices().db, event.locals.user.id) : '/login'
		);
	}
};
