import { error } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { devMailboxEnabled } from '$lib/server/email/dev-mailbox';
import { readMailbox } from '$lib/server/email/transports';
import { useServices } from '$lib/server/runtime';
import type { PageServerLoad } from './$types';

/**
 * Development inbox for EMAIL_PROVIDER=mailbox. Shows every email the app "sent" so flows like
 * verification and password reset can be completed locally. Served only by `npm run dev` —
 * see devMailboxEnabled() for why built servers never serve it.
 */
export const load: PageServerLoad = async (event) => {
	const { config, email } = useServices();
	if (!devMailboxEnabled({ viteDev: dev, config, transport: email.transport })) {
		error(404, 'Not found');
	}

	const messages = await readMailbox(config.email.mailboxDir, 100);
	const selectedId = event.url.searchParams.get('id');
	return {
		messages: messages.map(({ id, to, subject, createdAt }) => ({ id, to, subject, createdAt })),
		selected: messages.find((message) => message.id === selectedId) ?? messages[0] ?? null
	};
};
