import { z } from 'zod';
import { listUserSessions } from '$lib/server/auth/sessions';
import { setSessionCookie } from '$lib/server/auth/cookies';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { listSecurityEvents } from '$lib/server/services/audit';
import { changePassword, revokeOtherSessions, revokeSession } from '$lib/server/services/auth';
import {
	beginMfaEnrollment,
	confirmMfaEnrollment,
	disableMfa,
	getMfaStatus
} from '$lib/server/services/mfa';
import { listLinkedOAuthAccounts, unlinkOAuthAccount } from '$lib/server/services/oauth';
import { OAUTH_PROVIDERS } from '$lib/server/db/schema';
import { changePasswordSchema } from '$lib/validation/auth';
import { PASSWORD_MIN_LENGTH } from '$lib/validation/common';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const { db } = useServices();
	const page = z.coerce
		.number()
		.int()
		.min(1)
		.max(1000)
		.catch(1)
		.parse(event.url.searchParams.get('page') ?? 1);
	const [sessions, events, mfa, oauthAccounts] = await Promise.all([
		listUserSessions(db, user.id),
		listSecurityEvents(db, user.id, { page, pageSize: 15 }),
		getMfaStatus(db, user.id),
		listLinkedOAuthAccounts(db, user.id)
	]);
	return {
		sessions: sessions.map((session) => ({
			...session,
			current: session.id === event.locals.session?.id
		})),
		events,
		mfa,
		oauthAccounts,
		passwordMinLength: PASSWORD_MIN_LENGTH
	};
};

export const actions: Actions = {
	changePassword: async (event) => {
		const user = requireUser(event);
		const formData = await event.request.formData();
		const parsed = parseForm(changePasswordSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const s = useServices();
		const result = await runAction(() =>
			changePassword(
				s,
				{
					userId: user.id,
					currentSessionId: event.locals.session?.id ?? '',
					currentPassword: parsed.data.currentPassword,
					newPassword: parsed.data.newPassword
				},
				requestMeta(event)
			)
		);
		if (isFailure(result)) return result;
		// The session token was rotated; keep this browser signed in with the new one.
		setSessionCookie(event.cookies, s.config, result.token, result.session.expiresAt);
		return { message: 'Password changed. You were signed out on all other devices.' };
	},

	revokeSession: async (event) => {
		const user = requireUser(event);
		const parsed = parseForm(
			z.object({ id: z.string().regex(/^[0-9a-f]{64}$/) }),
			await event.request.formData()
		);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			revokeSession(useServices(), { user, sessionId: parsed.data.id }, requestMeta(event))
		);
		if (isFailure(result)) return result;
		return { message: result ? 'Session signed out.' : 'That session had already ended.' };
	},

	revokeOthers: async (event) => {
		const user = requireUser(event);
		const result = await runAction(() =>
			revokeOtherSessions(
				useServices(),
				{ user, currentSessionId: event.locals.session?.id ?? '' },
				requestMeta(event)
			)
		);
		if (isFailure(result)) return result;
		return {
			message:
				result === 0
					? 'No other sessions were active.'
					: `Signed out of ${result} other session(s).`
		};
	},

	beginMfa: async (event) => {
		const user = requireUser(event);
		const result = await runAction(() => beginMfaEnrollment(useServices(), user));
		if (isFailure(result)) return result;
		return { mfaSetup: result };
	},

	confirmMfa: async (event) => {
		const user = requireUser(event);
		const parsed = parseForm(
			z.object({ code: z.string().trim().min(6, 'Enter the 6-digit code.').max(12) }),
			await event.request.formData()
		);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			confirmMfaEnrollment(useServices(), { user, code: parsed.data.code }, requestMeta(event))
		);
		if (isFailure(result)) return result;
		return {
			message: 'Two-factor authentication is now enabled. Save your recovery codes below.',
			recoveryCodes: result.recoveryCodes
		};
	},

	disableMfa: async (event) => {
		const user = requireUser(event);
		const parsed = parseForm(
			z.object({
				password: z.string().min(1, 'Current password is required.'),
				code: z.string().trim().min(6, 'Enter an authenticator or recovery code.').max(32)
			}),
			await event.request.formData()
		);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			disableMfa(useServices(), { user, ...parsed.data }, requestMeta(event))
		);
		if (isFailure(result)) return result;
		return { message: 'Two-factor authentication has been disabled.' };
	},

	unlinkOAuth: async (event) => {
		const user = requireUser(event);
		const parsed = parseForm(
			z.object({ provider: z.enum(OAUTH_PROVIDERS) }),
			await event.request.formData()
		);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			unlinkOAuthAccount(
				useServices(),
				{ user, provider: parsed.data.provider },
				requestMeta(event)
			)
		);
		if (isFailure(result)) return result;
		return {
			message: result ? 'Connected account unlinked.' : 'That account was already unlinked.'
		};
	}
};
