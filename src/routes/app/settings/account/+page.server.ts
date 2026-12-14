import { dev } from '$app/environment';
import { devMailboxEnabled } from '$lib/server/email/dev-mailbox';
import { fail, redirect } from '@sveltejs/kit';
import { clearSessionCookie } from '$lib/server/auth/cookies';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { accountDeletionPreview, deleteAccount } from '$lib/server/services/account';
import { requestEmailChange, resendVerificationEmail } from '$lib/server/services/auth';
import { changeEmailSchema, deleteAccountSchema } from '$lib/validation/auth';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const s = useServices();
	return {
		deletion: await accountDeletionPreview(s.db, user.id),
		devMailbox: devMailboxEnabled({ viteDev: dev, config: s.config, transport: s.email.transport })
	};
};

export const actions: Actions = {
	resendVerification: async (event) => {
		const user = requireUser(event);
		if (user.emailVerified) return { message: 'Your email address is already verified.' };
		const result = await runAction(() => resendVerificationEmail(useServices(), user.id));
		if (isFailure(result)) return result;
		if (!result)
			return fail(502, {
				message: 'The verification email could not be sent. Please try again later.'
			});
		return { message: `Verification email sent to ${user.email}.` };
	},

	changeEmail: async (event) => {
		const user = requireUser(event);
		const formData = await event.request.formData();
		const parsed = parseForm(changeEmailSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(
			() =>
				requestEmailChange(useServices(), { userId: user.id, ...parsed.data }, requestMeta(event)),
			formData
		);
		if (isFailure(result)) return result;
		return {
			message: `We sent a confirmation link to ${parsed.data.newEmail}. Your email changes once you open it.`
		};
	},

	deleteAccount: async (event) => {
		const user = requireUser(event);
		const formData = await event.request.formData();
		const parsed = parseForm(deleteAccountSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const s = useServices();
		const result = await runAction(
			() => deleteAccount(s, user, { password: parsed.data.password }, requestMeta(event)),
			formData
		);
		if (isFailure(result)) return result;
		clearSessionCookie(event.cookies, s.config);
		setFlash(event.cookies, { type: 'success', message: 'Your account has been deleted.' });
		// A dynamic page (not the prerendered landing page) so the flash message is shown.
		redirect(303, '/login');
	}
};
