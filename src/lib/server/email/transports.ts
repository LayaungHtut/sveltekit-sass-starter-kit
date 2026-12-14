import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Logger } from '$lib/server/logger';
import { ProviderError } from '$lib/server/errors';

export interface OutgoingEmail {
	from: string;
	to: string;
	subject: string;
	html: string;
	text: string;
}

export interface SendResult {
	/** Provider message id when the provider returns one. */
	id: string | null;
}

/**
 * The only thing a provider needs to implement. `send` must throw (preferably a
 * `ProviderError`) when the provider did not accept the message — callers rely on that to
 * avoid telling users an email was sent when it was not.
 */
export interface EmailTransport {
	readonly name: string;
	/** `true` when messages actually leave the machine. Used for honest UI copy. */
	readonly delivers: boolean;
	send(email: OutgoingEmail): Promise<SendResult>;
}

type Fetch = typeof fetch;

/** Prints emails to the server log. Development only — config validation forbids it in production. */
export function createLogTransport(logger: Logger): EmailTransport {
	return {
		name: 'log',
		delivers: false,
		async send(email) {
			logger.info(`Email (not delivered) to ${email.to}: ${email.subject}\n${email.text}`);
			return { id: null };
		}
	};
}

export interface MailboxEmail extends OutgoingEmail {
	id: string;
	createdAt: string;
}

/**
 * Writes emails as JSON files to a local directory. They can be read at /dev/mailbox while the
 * app runs outside production, and E2E tests read them to follow password-reset links.
 */
export function createMailboxTransport(directory: string, logger: Logger): EmailTransport {
	const dir = resolve(directory);
	return {
		name: 'mailbox',
		delivers: false,
		async send(email) {
			const message: MailboxEmail = {
				...email,
				id: randomUUID(),
				createdAt: new Date().toISOString()
			};
			await mkdir(dir, { recursive: true });
			const file = `${message.createdAt.replace(/[:.]/g, '-')}_${message.id}.json`;
			await writeFile(join(dir, file), JSON.stringify(message, null, 2));
			logger.info(
				`Email stored in dev mailbox for ${email.to}: ${email.subject} (open /dev/mailbox)`
			);
			return { id: message.id };
		}
	};
}

/** Reads the dev mailbox, newest first. */
export async function readMailbox(directory: string, limit = 50): Promise<MailboxEmail[]> {
	const dir = resolve(directory);
	let files: string[];
	try {
		files = (await readdir(dir)).filter((file) => file.endsWith('.json'));
	} catch {
		return [];
	}
	files.sort().reverse();
	const messages = await Promise.all(
		files
			.slice(0, limit)
			.map(async (file) => JSON.parse(await readFile(join(dir, file), 'utf8')) as MailboxEmail)
	);
	return messages;
}

/**
 * Resend (https://resend.com/docs/api-reference/emails/send-email).
 * Implemented against the documented HTTP API; verify with your own credentials before launch.
 */
export function createResendTransport(apiKey: string, fetchImpl: Fetch = fetch): EmailTransport {
	return {
		name: 'resend',
		delivers: true,
		async send(email) {
			const response = await postJson(fetchImpl, 'resend', 'https://api.resend.com/emails', {
				headers: { Authorization: `Bearer ${apiKey}` },
				body: {
					from: email.from,
					to: [email.to],
					subject: email.subject,
					html: email.html,
					text: email.text
				}
			});
			return { id: typeof response.id === 'string' ? response.id : null };
		}
	};
}

/**
 * Postmark (https://postmarkapp.com/developer/api/email-api).
 * Implemented against the documented HTTP API; verify with your own credentials before launch.
 */
export function createPostmarkTransport(
	serverToken: string,
	fetchImpl: Fetch = fetch
): EmailTransport {
	return {
		name: 'postmark',
		delivers: true,
		async send(email) {
			const response = await postJson(fetchImpl, 'postmark', 'https://api.postmarkapp.com/email', {
				headers: { 'X-Postmark-Server-Token': serverToken },
				body: {
					From: email.from,
					To: email.to,
					Subject: email.subject,
					HtmlBody: email.html,
					TextBody: email.text,
					MessageStream: 'outbound'
				}
			});
			return { id: typeof response.MessageID === 'string' ? response.MessageID : null };
		}
	};
}

const PROVIDER_TIMEOUT_MS = 10_000;

async function postJson(
	fetchImpl: Fetch,
	provider: string,
	url: string,
	options: { headers: Record<string, string>; body: unknown }
): Promise<Record<string, unknown>> {
	let response: Response;
	try {
		response = await fetchImpl(url, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Accept: 'application/json',
				...options.headers
			},
			body: JSON.stringify(options.body),
			signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)
		});
	} catch (error) {
		throw new ProviderError(provider, 'The email provider could not be reached.', error);
	}
	if (!response.ok) {
		// Provider error bodies can contain the recipient address; keep only the status.
		throw new ProviderError(
			provider,
			`The email provider rejected the message (HTTP ${response.status}).`
		);
	}
	return (await response.json().catch(() => ({}))) as Record<string, unknown>;
}
