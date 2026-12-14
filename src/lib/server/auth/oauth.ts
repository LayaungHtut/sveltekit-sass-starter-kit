import { createHash } from 'node:crypto';
import { randomToken } from '$lib/server/crypto';
import type { OAuthProviderName } from '$lib/server/db/schema';
import { ProviderError } from '$lib/server/errors';

export interface OAuthClientCredentials {
	clientId: string;
	clientSecret: string;
}

export interface OAuthProfile {
	provider: OAuthProviderName;
	providerAccountId: string;
	email: string;
	emailVerified: boolean;
	name: string;
}

export function generatePkcePair(): { verifier: string; challenge: string } {
	const verifier = randomToken(32);
	const challenge = createHash('sha256').update(verifier).digest('base64url');
	return { verifier, challenge };
}

export function buildOAuthAuthorizeUrl(params: {
	provider: OAuthProviderName;
	clientId: string;
	redirectUri: string;
	state: string;
	codeChallenge: string;
}): string {
	if (params.provider === 'google') {
		const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
		url.searchParams.set('client_id', params.clientId);
		url.searchParams.set('redirect_uri', params.redirectUri);
		url.searchParams.set('response_type', 'code');
		url.searchParams.set('scope', 'openid email profile');
		url.searchParams.set('state', params.state);
		url.searchParams.set('code_challenge', params.codeChallenge);
		url.searchParams.set('code_challenge_method', 'S256');
		url.searchParams.set('prompt', 'select_account');
		return url.toString();
	}

	const url = new URL('https://github.com/login/oauth/authorize');
	url.searchParams.set('client_id', params.clientId);
	url.searchParams.set('redirect_uri', params.redirectUri);
	url.searchParams.set('scope', 'read:user user:email');
	url.searchParams.set('state', params.state);
	url.searchParams.set('code_challenge', params.codeChallenge);
	url.searchParams.set('code_challenge_method', 'S256');
	return url.toString();
}

export async function exchangeOAuthCode(params: {
	provider: OAuthProviderName;
	credentials: OAuthClientCredentials;
	code: string;
	redirectUri: string;
	codeVerifier: string;
	fetchImpl?: typeof fetch;
}): Promise<OAuthProfile> {
	const fetchImpl = params.fetchImpl ?? fetch;

	if (params.provider === 'google') {
		const tokenRes = await fetchImpl('https://oauth2.googleapis.com/token', {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				client_id: params.credentials.clientId,
				client_secret: params.credentials.clientSecret,
				code: params.code,
				redirect_uri: params.redirectUri,
				grant_type: 'authorization_code',
				code_verifier: params.codeVerifier
			})
		});
		if (!tokenRes.ok) {
			throw new ProviderError('google', 'Google sign-in could not be completed. Please try again.');
		}
		const tokenJson = (await tokenRes.json()) as { access_token?: string };
		if (!tokenJson.access_token) {
			throw new ProviderError('google', 'Google did not return an access token.');
		}

		const userRes = await fetchImpl('https://openidconnect.googleapis.com/v1/userinfo', {
			headers: { authorization: `Bearer ${tokenJson.access_token}` }
		});
		if (!userRes.ok) {
			throw new ProviderError('google', 'Could not load your Google profile.');
		}
		const profile = (await userRes.json()) as {
			sub?: string;
			email?: string;
			email_verified?: boolean;
			name?: string;
		};
		if (!profile.sub || !profile.email) {
			throw new ProviderError('google', 'Google profile did not include an email address.');
		}
		return {
			provider: 'google',
			providerAccountId: profile.sub,
			email: profile.email.trim().toLowerCase(),
			emailVerified: Boolean(profile.email_verified),
			name: profile.name?.trim() || profile.email.split('@')[0]
		};
	}

	// GitHub OAuth 2.0
	const tokenRes = await fetchImpl('https://github.com/login/oauth/access_token', {
		method: 'POST',
		headers: {
			accept: 'application/json',
			'content-type': 'application/x-www-form-urlencoded'
		},
		body: new URLSearchParams({
			client_id: params.credentials.clientId,
			client_secret: params.credentials.clientSecret,
			code: params.code,
			redirect_uri: params.redirectUri,
			code_verifier: params.codeVerifier
		})
	});
	if (!tokenRes.ok) {
		throw new ProviderError('github', 'GitHub sign-in could not be completed. Please try again.');
	}
	const tokenJson = (await tokenRes.json()) as { access_token?: string };
	if (!tokenJson.access_token) {
		throw new ProviderError('github', 'GitHub did not return an access token.');
	}

	const ghHeaders = {
		authorization: `Bearer ${tokenJson.access_token}`,
		accept: 'application/vnd.github+json',
		'user-agent': 'SaaSForge'
	};
	const [userRes, emailsRes] = await Promise.all([
		fetchImpl('https://api.github.com/user', { headers: ghHeaders }),
		fetchImpl('https://api.github.com/user/emails', { headers: ghHeaders })
	]);
	if (!userRes.ok) {
		throw new ProviderError('github', 'Could not load your GitHub profile.');
	}
	const ghUser = (await userRes.json()) as {
		id?: number;
		login?: string;
		name?: string | null;
		email?: string | null;
	};
	const ghEmails = emailsRes.ok
		? ((await emailsRes.json()) as Array<{
				email: string;
				primary: boolean;
				verified: boolean;
			}>)
		: [];
	const primaryVerified =
		ghEmails.find((e) => e.primary && e.verified) ?? ghEmails.find((e) => e.verified);
	const email = primaryVerified?.email ?? ghUser.email ?? '';
	if (!ghUser.id || !email) {
		throw new ProviderError(
			'github',
			'GitHub did not provide a usable email address for your account.'
		);
	}

	return {
		provider: 'github',
		providerAccountId: String(ghUser.id),
		email: email.trim().toLowerCase(),
		emailVerified: Boolean(primaryVerified?.verified),
		name: ghUser.name?.trim() || ghUser.login || email.split('@')[0]
	};
}
