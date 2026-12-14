import type { AppConfig } from '$lib/server/config';
import type { Logger } from '$lib/server/logger';
import {
	emailChangeTemplate,
	invitationTemplate,
	notificationTemplate,
	passwordResetTemplate,
	verifyEmailTemplate,
	type RenderedEmail
} from './templates';
import {
	createLogTransport,
	createMailboxTransport,
	createPostmarkTransport,
	createResendTransport,
	type EmailTransport,
	type SendResult
} from './transports';

export type { EmailTransport, OutgoingEmail, SendResult } from './transports';

/**
 * Application-facing email API. Business code calls these methods and never touches a
 * provider directly. Every method throws if the transport did not accept the message.
 */
export interface EmailService {
	/** Name of the active transport (log, mailbox, resend, postmark). */
	readonly transport: string;
	/** Whether messages actually leave this machine. */
	readonly delivers: boolean;
	send(to: string, email: RenderedEmail): Promise<SendResult>;
	sendVerificationEmail(to: string, input: { name: string; url: string }): Promise<SendResult>;
	sendPasswordResetEmail(to: string, input: { name: string; url: string }): Promise<SendResult>;
	sendEmailChangeEmail(
		to: string,
		input: { name: string; url: string; newEmail: string }
	): Promise<SendResult>;
	sendInvitationEmail(
		to: string,
		input: { organizationName: string; inviterName: string; role: string; url: string }
	): Promise<SendResult>;
	sendNotificationEmail(
		to: string,
		input: { name: string; title: string; body: string; url: string | null }
	): Promise<SendResult>;
}

export function createEmailService(
	transport: EmailTransport,
	from: string,
	logger: Logger
): EmailService {
	const send = async (to: string, email: RenderedEmail) => {
		const result = await transport.send({ from, to, ...email });
		logger.debug('Email accepted by transport', {
			transport: transport.name,
			subject: email.subject
		});
		return result;
	};

	return {
		transport: transport.name,
		delivers: transport.delivers,
		send,
		sendVerificationEmail: (to, input) => send(to, verifyEmailTemplate(input)),
		sendPasswordResetEmail: (to, input) => send(to, passwordResetTemplate(input)),
		sendEmailChangeEmail: (to, input) => send(to, emailChangeTemplate(input)),
		sendInvitationEmail: (to, input) => send(to, invitationTemplate(input)),
		sendNotificationEmail: (to, input) => send(to, notificationTemplate(input))
	};
}

export function createTransportFromConfig(
	config: AppConfig['email'],
	logger: Logger
): EmailTransport {
	switch (config.provider) {
		case 'log':
			return createLogTransport(logger);
		case 'mailbox':
			return createMailboxTransport(config.mailboxDir, logger);
		case 'resend':
			return createResendTransport(config.resendApiKey ?? '');
		case 'postmark':
			return createPostmarkTransport(config.postmarkServerToken ?? '');
	}
}
