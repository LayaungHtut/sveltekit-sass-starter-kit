import { redirect } from '@sveltejs/kit';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, runAction } from '$lib/server/http/forms';
import { requestMeta } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { confirmEmailChange } from '$lib/server/services/auth';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ setHeaders }) => {
	setHeaders({ 'Referrer-Policy': 'no-referrer' });
};

export const actions: Actions = {
	default: async (event) => {
		const result = await runAction(() =>
			confirmEmailChange(useServices(), event.params.token, requestMeta(event))
		);
		if (isFailure(result)) return result;
		setFlash(event.cookies, {
			type: 'success',
			message: `Your email address is now ${result.email}.`
		});
		redirect(303, event.locals.user ? '/app/settings/account' : '/login');
	}
};
