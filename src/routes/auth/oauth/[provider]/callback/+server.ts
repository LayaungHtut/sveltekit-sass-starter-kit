import { error, redirect } from '@sveltejs/kit';
import { setSessionCookie } from '$lib/server/auth/cookies';
import { exchangeOAuthCode } from '$lib/server/auth/oauth';
import { safeEqual } from '$lib/server/crypto';
import { OAUTH_PROVIDERS, type OAuthProviderName } from '$lib/server/db/schema';
import { isAppError } from '$lib/server/errors';
import { setFlash } from '$lib/server/http/flash';
import { requestMeta } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { signInWithOAuth } from '$lib/server/services/oauth';
import { safeRedirectPath } from '$lib/utils/safe-redirect';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
	const provider = event.params.provider as OAuthProviderName;
	if (!OAUTH_PROVIDERS.includes(provider)) error(404, 'Unknown OAuth provider.');

	const s = useServices();
	const credentials = s.config.oauth[provider];
	if (!credentials) error(404, `OAuth provider "${provider}" is not configured.`);

	const failToLogin = (message: string): never => {
		setFlash(event.cookies, { type: 'error', message });
		return redirect(303, '/login');
	};

	const oauthError = event.url.searchParams.get('error');
	if (oauthError) {
		return failToLogin('Sign-in was cancelled or denied by the provider.');
	}

	const code = event.url.searchParams.get('code');
	const state = event.url.searchParams.get('state');
	const rawCookie = event.cookies.get('sf_oauth_state');
	event.cookies.delete('sf_oauth_state', { path: '/auth/oauth' });

	if (!code || !state || !rawCookie) {
		return failToLogin('Invalid or expired OAuth session. Please try signing in again.');
	}

	let stored: { provider: string; state: string; verifier: string; redirectTo: string };
	try {
		stored = JSON.parse(rawCookie) as typeof stored;
	} catch {
		return failToLogin('Invalid OAuth state. Please try signing in again.');
	}

	if (stored.provider !== provider || !safeEqual(stored.state, state)) {
		return failToLogin('OAuth state mismatch. Please try signing in again.');
	}

	const redirectUri = `${s.config.appUrl}/auth/oauth/${provider}/callback`;
	const redirectTo = safeRedirectPath(stored.redirectTo);

	try {
		const profile = await exchangeOAuthCode({
			provider,
			credentials,
			code,
			redirectUri,
			codeVerifier: stored.verifier
		});
		const outcome = await signInWithOAuth(s, profile, requestMeta(event));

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
	} catch (err) {
		if (isAppError(err)) failToLogin(err.message);
		// Re-throw SvelteKit redirects and unexpected errors.
		throw err;
	}
};
