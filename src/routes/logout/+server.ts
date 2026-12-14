import { redirect } from '@sveltejs/kit';
import { clearSessionCookie } from '$lib/server/auth/cookies';
import { requestMeta } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { logoutUser } from '$lib/server/services/auth';
import type { RequestHandler } from './$types';

/**
 * Sign-out is POST-only: a GET logout could be triggered by any <img> on another site.
 * SvelteKit rejects cross-origin form posts, so this cannot be forged either.
 */
export const POST: RequestHandler = async (event) => {
	const s = useServices();
	if (event.locals.session && event.locals.user) {
		await logoutUser(
			s,
			{ sessionId: event.locals.session.id, user: event.locals.user },
			requestMeta(event)
		);
	}
	clearSessionCookie(event.cookies, s.config);
	redirect(303, '/login');
};

export const GET: RequestHandler = () => redirect(303, '/app');
