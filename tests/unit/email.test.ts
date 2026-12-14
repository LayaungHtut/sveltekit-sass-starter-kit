import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createEmailService } from '$lib/server/email';
import { devMailboxEnabled } from '$lib/server/email/dev-mailbox';
import { invitationTemplate, passwordResetTemplate } from '$lib/server/email/templates';
import {
	createMailboxTransport,
	createPostmarkTransport,
	createResendTransport,
	readMailbox
} from '$lib/server/email/transports';
import { ProviderError } from '$lib/server/errors';
import { createLogger } from '$lib/server/logger';

const silentLogger = createLogger({ level: 'error', format: 'json', write: () => {} });

describe('email templates', () => {
	it('escapes interpolated values in HTML', () => {
		const email = invitationTemplate({
			organizationName: '<script>alert(1)</script>',
			inviterName: 'Eve "the" <b>',
			role: 'member',
			url: 'https://app.example.com/invite/abc'
		});
		expect(email.html).not.toContain('<script>');
		expect(email.html).toContain('&lt;script&gt;');
		expect(email.text).toContain('https://app.example.com/invite/abc');
	});

	it('includes the action link in both HTML and plain text', () => {
		const email = passwordResetTemplate({
			name: 'Avery',
			url: 'https://app.example.com/reset-password/t0k3n'
		});
		expect(email.html).toContain('href="https://app.example.com/reset-password/t0k3n"');
		expect(email.text).toContain('https://app.example.com/reset-password/t0k3n');
		expect(email.subject).toMatch(/reset/i);
	});
});

describe('dev mailbox exposure policy', () => {
	const development = { isProduction: false };

	it('is served only by the Vite dev server', () => {
		expect(devMailboxEnabled({ viteDev: true, config: development, transport: 'mailbox' })).toBe(
			true
		);
	});

	it('is never served by a built server, even with APP_ENV=development or test', () => {
		// A built server behind a same-host reverse proxy sees every client as 127.0.0.1, so no
		// client-address check can make this safe. The decision must not depend on the request.
		expect(devMailboxEnabled({ viteDev: false, config: development, transport: 'mailbox' })).toBe(
			false
		);
	});

	it('is off in production and for other transports', () => {
		expect(
			devMailboxEnabled({ viteDev: true, config: { isProduction: true }, transport: 'mailbox' })
		).toBe(false);
		expect(devMailboxEnabled({ viteDev: true, config: development, transport: 'log' })).toBe(false);
	});
});

describe('mailbox transport (development)', () => {
	it('stores messages that can be read back, newest first', async () => {
		const dir = await mkdtemp(join(tmpdir(), 'saasforge-mailbox-'));
		try {
			const service = createEmailService(
				createMailboxTransport(dir, silentLogger),
				'App <no-reply@example.com>',
				silentLogger
			);
			await service.sendPasswordResetEmail('first@example.com', { name: 'A', url: 'https://x/1' });
			await new Promise((resolve) => setTimeout(resolve, 5));
			await service.sendPasswordResetEmail('second@example.com', { name: 'B', url: 'https://x/2' });
			const messages = await readMailbox(dir);
			expect(messages.map((m) => m.to)).toEqual(['second@example.com', 'first@example.com']);
			expect(service.delivers).toBe(false);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});

describe('HTTP email providers', () => {
	const email = {
		from: 'App <a@example.com>',
		to: 'b@example.com',
		subject: 'Hi',
		html: '<p>Hi</p>',
		text: 'Hi'
	};

	it('sends the documented Resend request', async () => {
		const fetchMock = vi.fn(
			async () => new Response(JSON.stringify({ id: 'msg_1' }), { status: 200 })
		);
		const result = await createResendTransport('re_key', fetchMock as unknown as typeof fetch).send(
			email
		);
		expect(result.id).toBe('msg_1');
		const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe('https://api.resend.com/emails');
		expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_key');
		expect(JSON.parse(init.body as string)).toMatchObject({ to: ['b@example.com'], subject: 'Hi' });
	});

	it('sends the documented Postmark request', async () => {
		const fetchMock = vi.fn(
			async () => new Response(JSON.stringify({ MessageID: 'pm_1' }), { status: 200 })
		);
		const result = await createPostmarkTransport(
			'pm_token',
			fetchMock as unknown as typeof fetch
		).send(email);
		expect(result.id).toBe('pm_1');
		const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect((init.headers as Record<string, string>)['X-Postmark-Server-Token']).toBe('pm_token');
		expect(JSON.parse(init.body as string)).toMatchObject({ To: 'b@example.com', TextBody: 'Hi' });
	});

	it('throws ProviderError when the provider rejects the message (never reports false success)', async () => {
		const fetchMock = vi.fn(
			async () => new Response('{"message":"invalid from"}', { status: 422 })
		);
		await expect(
			createResendTransport('k', fetchMock as unknown as typeof fetch).send(email)
		).rejects.toBeInstanceOf(ProviderError);
	});

	it('throws ProviderError when the provider is unreachable', async () => {
		const fetchMock = vi.fn(async () => {
			throw new TypeError('fetch failed');
		});
		await expect(
			createPostmarkTransport('k', fetchMock as unknown as typeof fetch).send(email)
		).rejects.toBeInstanceOf(ProviderError);
	});
});
