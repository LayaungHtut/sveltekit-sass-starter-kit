# Email

All email goes through one small service (`src/lib/server/email/`). Business code calls methods like `sendPasswordResetEmail()`; a **transport** decides what happens to the message.

## Transports

| `EMAIL_PROVIDER` | Delivers?                                                 | Use for                                                                     | Verified                                                                   |
| ---------------- | --------------------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `mailbox`        | No — writes JSON files to `MAILBOX_DIR`                   | Development (default). Read messages at `/dev/mailbox` under `npm run dev`. | Yes (tests)                                                                |
| `log`            | No — prints to the server log                             | Quick debugging                                                             | Yes                                                                        |
| `resend`         | Yes, via the [Resend](https://resend.com) HTTP API        | Production                                                                  | Request format tested; **send a real message with your key before launch** |
| `postmark`       | Yes, via the [Postmark](https://postmarkapp.com) HTTP API | Production                                                                  | Request format tested; **send a real message with your key before launch** |

Production refuses to start with `mailbox` or `log`, because password resets and verification would silently never arrive.

The `/dev/mailbox` page is served only by the Vite development server (`npm run dev`). A built server (`node build`, Docker) answers 404 there even with `APP_ENV=development` or `test`, because the mailbox contains sign-in and reset links. When you run a built server locally with the mailbox transport (as the Playwright suite does), read the JSON files in `MAILBOX_DIR` directly.

## Messages

| Method                   | Sent when                                                                             | Template                |
| ------------------------ | ------------------------------------------------------------------------------------- | ----------------------- |
| `sendVerificationEmail`  | Sign-up, "Resend verification email"                                                  | `verifyEmailTemplate`   |
| `sendPasswordResetEmail` | "Forgot password"                                                                     | `passwordResetTemplate` |
| `sendEmailChangeEmail`   | Changing email (to the new address)                                                   | `emailChangeTemplate`   |
| `sendInvitationEmail`    | Invitations and resends                                                               | `invitationTemplate`    |
| `sendNotificationEmail`  | Notifications the user opted into; "your email was changed" notice to the old address | `notificationTemplate`  |

Templates (`templates.ts`) produce a subject, an HTML body (inline styles, single column, escaped values) and a plain-text body. Product name, owner line, button color and support email come from `src/lib/config/brand.ts` (see [Brand](./brand.md)).

## Honest delivery status

- A transport **throws** if the provider did not accept the message (`ProviderError`). The UI only says "we sent…" when it was accepted, and says so plainly when it was not (e.g. "Your account was created, but the verification email could not be sent").
- "Accepted by the provider" is not "delivered to the inbox". For bounces and complaints, configure your provider's webhooks or suppression lists.
- Password-reset requests always show the same message to avoid revealing which emails have accounts; sending failures are logged instead.
- Emails are sent inside the request. If you need retries or high volume, put a queue (e.g. a `jobs` table polled by a worker, or your platform's queue) between the service and the transport.

## Setting up Resend

1. Verify your sending domain in Resend (SPF and DKIM DNS records).
2. Create an API key with "sending access".
3. Set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY=re_…`, `EMAIL_FROM="Your App <no-reply@yourdomain.com>"`.
4. Trigger "Forgot password" for your own address and confirm it arrives.

## Setting up Postmark

1. Create a server, verify your sender signature or domain.
2. Copy the **Server API token**.
3. Set `EMAIL_PROVIDER=postmark`, `POSTMARK_SERVER_TOKEN=…`, `EMAIL_FROM=…`. Messages use the `outbound` stream.
4. Send yourself a test reset email.

## Adding a provider (SES, SendGrid, SMTP…)

Implement `EmailTransport`:

```ts
export function createMyTransport(apiKey: string): EmailTransport {
	return {
		name: 'my-provider',
		delivers: true,
		async send(email) {
			const response = await fetch('https://api.my-provider.example/send', { … });
			if (!response.ok) throw new ProviderError('my-provider', `Rejected (HTTP ${response.status}).`);
			return { id: (await response.json()).id ?? null };
		}
	};
}
```

Add it to `EMAIL_PROVIDER` in the config schema and to `createTransportFromConfig()`. For SMTP, a library such as Nodemailer can be wrapped the same way.

## Adding an email

Add a template function in `templates.ts` (use `layout()`), a method on `EmailService`, and call it from a service. Keep secrets out of email bodies except the one-time link the email exists for.
