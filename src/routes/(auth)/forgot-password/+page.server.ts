import { dev } from '$app/environment';
import { devMailboxEnabled } from '$lib/server/email/dev-mailbox';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { requestPasswordReset } from '$lib/server/services/auth';
import { forgotPasswordSchema } from '$lib/validation/auth';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const { config, email } = useServices();
	return { mailbox: devMailboxEnabled({ viteDev: dev, config, transport: email.transport }) };
};

export const actions: Actions = {
	default: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseForm(forgotPasswordSchema, formData);
		if (!parsed.ok) return parsed.failure;

		const result = await runAction(
			() => requestPasswordReset(useServices(), parsed.data.email, requestMeta(event)),
			formData
		);
		if (isFailure(result)) return result;
		// Same response whether or not the account exists (no account enumeration).
		return { sent: true, email: parsed.data.email };
	}
};
