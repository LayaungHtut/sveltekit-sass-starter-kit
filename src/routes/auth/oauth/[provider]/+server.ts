import { error, redirect } from '@sveltejs/kit';
import { buildOAuthAuthorizeUrl, generatePkcePair } from '$lib/server/auth/oauth';
import { randomToken } from '$lib/server/crypto';
import { OAUTH_PROVIDERS, type OAuthProviderName } from '$lib/server/db/schema';
import { useServices } from '$lib/server/runtime';
import { safeRedirectPath } from '$lib/utils/safe-redirect';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, url, cookies }) => {
	const provider = params.provider as OAuthProviderName;
	if (!OAUTH_PROVIDERS.includes(provider)) error(404, 'Unknown OAuth provider.');

	const { config } = useServices();
	const credentials = config.oauth[provider];
	if (!credentials) error(404, `OAuth provider "${provider}" is not configured.`);

	const state = randomToken(24);
	const pkce = generatePkcePair();
	const redirectTo = safeRedirectPath(url.searchParams.get('redirectTo'));
	const redirectUri = `${config.appUrl}/auth/oauth/${provider}/callback`;

	cookies.set(
		'sf_oauth_state',
		JSON.stringify({ provider, state, verifier: pkce.verifier, redirectTo }),
		{
			path: '/auth/oauth',
			httpOnly: true,
			sameSite: 'lax',
			secure: config.isProduction,
			maxAge: 10 * 60
		}
	);

	redirect(
		302,
		buildOAuthAuthorizeUrl({
			provider,
			clientId: credentials.clientId,
			redirectUri,
			state,
			codeChallenge: pkce.challenge
		})
	);
};
