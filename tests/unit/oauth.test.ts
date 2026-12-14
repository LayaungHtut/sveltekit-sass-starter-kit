import { describe, expect, it } from 'vitest';
import {
	buildOAuthAuthorizeUrl,
	exchangeOAuthCode,
	generatePkcePair
} from '$lib/server/auth/oauth';

describe('OAuth helpers', () => {
	it('builds Google and GitHub authorization URLs with PKCE S256', () => {
		const pkce = generatePkcePair();
		expect(pkce.verifier.length).toBeGreaterThan(30);
		expect(pkce.challenge.length).toBeGreaterThan(30);

		const googleUrl = new URL(
			buildOAuthAuthorizeUrl({
				provider: 'google',
				clientId: 'g-id',
				redirectUri: 'https://app.example.com/auth/oauth/google/callback',
				state: 'state-123',
				codeChallenge: pkce.challenge
			})
		);
		expect(googleUrl.origin).toBe('https://accounts.google.com');
		expect(googleUrl.searchParams.get('code_challenge_method')).toBe('S256');
		expect(googleUrl.searchParams.get('state')).toBe('state-123');

		const githubUrl = new URL(
			buildOAuthAuthorizeUrl({
				provider: 'github',
				clientId: 'gh-id',
				redirectUri: 'https://app.example.com/auth/oauth/github/callback',
				state: 'state-456',
				codeChallenge: pkce.challenge
			})
		);
		expect(githubUrl.origin).toBe('https://github.com');
		expect(githubUrl.searchParams.get('scope')).toBe('read:user user:email');
	});

	it('exchanges Google and GitHub codes for normalized profiles', async () => {
		const mockFetch: typeof fetch = async (input) => {
			const url = input.toString();
			if (url.includes('oauth2.googleapis.com/token')) {
				return Response.json({ access_token: 'g-tok' });
			}
			if (url.includes('openidconnect.googleapis.com/v1/userinfo')) {
				return Response.json({
					sub: 'sub-42',
					email: 'Ada@Example.com',
					email_verified: true,
					name: 'Ada Lovelace'
				});
			}
			if (url.includes('github.com/login/oauth/access_token')) {
				return Response.json({ access_token: 'gh-tok' });
			}
			if (url.endsWith('/user')) {
				return Response.json({ id: 99, login: 'octocat', name: 'The Octocat' });
			}
			if (url.endsWith('/user/emails')) {
				return Response.json([
					{ email: 'unverified@example.com', primary: false, verified: false },
					{ email: 'octo@example.com', primary: true, verified: true }
				]);
			}
			return new Response(null, { status: 404 });
		};

		const google = await exchangeOAuthCode({
			provider: 'google',
			credentials: { clientId: 'id', clientSecret: 'sec' },
			code: 'abc',
			redirectUri: 'https://app.example.com/auth/oauth/google/callback',
			codeVerifier: 'verifier',
			fetchImpl: mockFetch
		});
		expect(google).toEqual({
			provider: 'google',
			providerAccountId: 'sub-42',
			email: 'ada@example.com',
			emailVerified: true,
			name: 'Ada Lovelace'
		});

		const github = await exchangeOAuthCode({
			provider: 'github',
			credentials: { clientId: 'id', clientSecret: 'sec' },
			code: 'xyz',
			redirectUri: 'https://app.example.com/auth/oauth/github/callback',
			codeVerifier: 'verifier',
			fetchImpl: mockFetch
		});
		expect(github).toEqual({
			provider: 'github',
			providerAccountId: '99',
			email: 'octo@example.com',
			emailVerified: true,
			name: 'The Octocat'
		});
	});
});
