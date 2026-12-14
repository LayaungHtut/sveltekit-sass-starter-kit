import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateTotpCode } from '$lib/server/auth/totp';
import { loginOrChallenge, registerUser } from '$lib/server/services/auth';
import {
	beginMfaEnrollment,
	completeMfaLogin,
	confirmMfaEnrollment,
	disableMfa,
	getMfaStatus
} from '$lib/server/services/mfa';
import { notifyUser } from '$lib/server/services/notifications';
import {
	listLinkedOAuthAccounts,
	signInWithOAuth,
	unlinkOAuthAccount
} from '$lib/server/services/oauth';
import { setupTestContext, type TestContext } from './helpers';

let ctx: TestContext;

beforeAll(async () => {
	ctx = await setupTestContext();
});

afterAll(async () => {
	await ctx?.close();
});

describe('MFA, OAuth, and real-time notifications', () => {
	it('enrolls TOTP MFA, challenges login, accepts TOTP and recovery codes, and disables MFA', async () => {
		const { user } = await registerUser(
			ctx.services,
			{ name: 'Grace Hopper', email: 'grace@example.com', password: 'super-secret-password' },
			{ ip: '127.0.0.1', userAgent: 'vitest' }
		);

		const setup = await beginMfaEnrollment(ctx.services, user);
		const validCode = generateTotpCode(setup.secret);
		const { recoveryCodes } = await confirmMfaEnrollment(
			ctx.services,
			{ user, code: validCode },
			{ ip: '127.0.0.1', userAgent: 'vitest' }
		);
		expect(recoveryCodes).toHaveLength(8);

		const status = await getMfaStatus(ctx.services.db, user.id);
		expect(status.enabled).toBe(true);
		expect(status.remainingRecoveryCodes).toBe(8);

		// Password sign-in now returns an MFA challenge instead of a session.
		const challenge = await loginOrChallenge(
			ctx.services,
			{ email: 'grace@example.com', password: 'super-secret-password' },
			{ ip: '127.0.0.1', userAgent: 'vitest' }
		);
		expect(challenge.status).toBe('mfa_required');
		if (challenge.status !== 'mfa_required') return;

		// Complete login using a single-use recovery code.
		const completed = await completeMfaLogin(
			ctx.services,
			{ challengeToken: challenge.challengeToken, code: recoveryCodes[0] },
			{ ip: '127.0.0.1', userAgent: 'vitest' }
		);
		expect(completed.user.id).toBe(user.id);

		const afterRecovery = await getMfaStatus(ctx.services.db, user.id);
		expect(afterRecovery.remainingRecoveryCodes).toBe(7);

		// Disable MFA with password + TOTP code.
		await disableMfa(
			ctx.services,
			{ user, password: 'super-secret-password', code: generateTotpCode(setup.secret) },
			{ ip: '127.0.0.1', userAgent: 'vitest' }
		);
		expect((await getMfaStatus(ctx.services.db, user.id)).enabled).toBe(false);
	});

	it('registers and links OAuth accounts, rejects unverified email collisions, and supports unlink', async () => {
		const first = await signInWithOAuth(
			ctx.services,
			{
				provider: 'github',
				providerAccountId: 'gh-101',
				email: 'linus@example.com',
				emailVerified: true,
				name: 'Linus'
			},
			{ ip: '127.0.0.1', userAgent: 'vitest' }
		);
		expect(first.status).toBe('authenticated');
		if (first.status !== 'authenticated') return;

		// Unverified Google account with the same email must NOT auto-link.
		await expect(
			signInWithOAuth(
				ctx.services,
				{
					provider: 'google',
					providerAccountId: 'g-unverified',
					email: 'linus@example.com',
					emailVerified: false,
					name: 'Linus'
				},
				{ ip: '127.0.0.1', userAgent: 'vitest' }
			)
		).rejects.toThrow(/already exists/);

		// Verified Google account with the same email links cleanly.
		const second = await signInWithOAuth(
			ctx.services,
			{
				provider: 'google',
				providerAccountId: 'g-verified',
				email: 'linus@example.com',
				emailVerified: true,
				name: 'Linus'
			},
			{ ip: '127.0.0.1', userAgent: 'vitest' }
		);
		expect(second.status).toBe('authenticated');
		if (second.status !== 'authenticated') return;
		expect(second.result.user.id).toBe(first.result.user.id);

		const linked = await listLinkedOAuthAccounts(ctx.services.db, first.result.user.id);
		expect(linked.map((a) => a.provider).sort()).toEqual(['github', 'google']);

		expect(
			await unlinkOAuthAccount(
				ctx.services,
				{ user: first.result.user, provider: 'google' },
				{ ip: '127.0.0.1', userAgent: 'vitest' }
			)
		).toBe(true);
	});

	it('publishes live events on the realtime notification bus when notifying a user', async () => {
		const { user } = await registerUser(
			ctx.services,
			{ name: 'Ada Realtime', email: 'realtime@example.com', password: 'super-secret-password' },
			{ ip: '127.0.0.1', userAgent: 'vitest' }
		);

		const received: string[] = [];
		const unsub = ctx.services.realtime.subscribe(user.id, (ev) => {
			received.push(ev.title);
		});

		await notifyUser(ctx.services, user.id, {
			category: 'security',
			type: 'security.test',
			title: 'New sign-in detected',
			body: 'Just now'
		});
		unsub();

		expect(received).toEqual(['New sign-in detected']);
	});
});
