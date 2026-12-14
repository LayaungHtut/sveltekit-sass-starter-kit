import { brand } from '$lib/config/brand';

/**
 * Transactional email templates. Each returns a subject plus HTML and plain-text bodies.
 * The HTML uses inline styles and a single-column layout that renders in every major client.
 * All interpolated values are escaped.
 */
export interface RenderedEmail {
	subject: string;
	html: string;
	text: string;
}

export function escapeHtml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}

interface LayoutInput {
	preheader: string;
	heading: string;
	paragraphs: string[];
	action?: { label: string; url: string };
	footnote?: string;
}

function layout({ preheader, heading, paragraphs, action, footnote }: LayoutInput): {
	html: string;
	text: string;
} {
	const body = paragraphs
		.map(
			(p) =>
				`<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#334155">${escapeHtml(p)}</p>`
		)
		.join('');
	const primary = escapeHtml(brand.colors.primary);
	const button = action
		? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="display:inline-block;background:${primary};color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:8px">${escapeHtml(action.label)}</a></p>
<p style="margin:0 0 16px;font-size:13px;line-height:20px;color:#64748b">If the button does not work, copy this link into your browser:<br><a href="${escapeHtml(action.url)}" style="color:${primary};word-break:break-all">${escapeHtml(action.url)}</a></p>`
		: '';
	const note = footnote
		? `<p style="margin:24px 0 0;font-size:13px;line-height:20px;color:#64748b">${escapeHtml(footnote)}</p>`
		: '';

	const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<span style="display:none;max-height:0;overflow:hidden">${escapeHtml(preheader)}</span>
<div style="max-width:560px;margin:0 auto;padding:32px 16px">
<p style="margin:0 0 24px;font-size:16px;font-weight:700;color:#0f172a">${escapeHtml(brand.name)}</p>
<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:32px">
<h1 style="margin:0 0 16px;font-size:20px;line-height:28px;color:#0f172a">${escapeHtml(heading)}</h1>
${body}${button}${note}
</div>
<p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#94a3b8">You received this email because of activity on your ${escapeHtml(brand.name)} account. Questions? Contact ${escapeHtml(brand.supportEmail)}.</p>
${brand.organization ? `<p style="margin:8px 0 0;font-size:12px;line-height:18px;color:#94a3b8">${escapeHtml(brand.fullName)}</p>` : ''}
</div></body></html>`;

	const text = [
		heading,
		'',
		...paragraphs.flatMap((p) => [p, '']),
		...(action ? [`${action.label}: ${action.url}`, ''] : []),
		...(footnote ? [footnote, ''] : []),
		`— ${brand.fullName}`
	].join('\n');

	return { html, text };
}

export function verifyEmailTemplate(input: { name: string; url: string }): RenderedEmail {
	return {
		subject: `Verify your email for ${brand.name}`,
		...layout({
			preheader: 'Confirm your email address to finish setting up your account.',
			heading: 'Confirm your email address',
			paragraphs: [
				`Hi ${input.name},`,
				`Please confirm that this is your email address for ${brand.name}.`
			],
			action: { label: 'Verify email address', url: input.url },
			footnote:
				'This link expires in 24 hours. If you did not create an account, you can ignore this email.'
		})
	};
}

export function passwordResetTemplate(input: { name: string; url: string }): RenderedEmail {
	return {
		subject: `Reset your ${brand.name} password`,
		...layout({
			preheader: 'Use this link to choose a new password.',
			heading: 'Reset your password',
			paragraphs: [
				`Hi ${input.name},`,
				'We received a request to reset the password for your account.'
			],
			action: { label: 'Choose a new password', url: input.url },
			footnote:
				'This link expires in 1 hour and can be used once. If you did not request a reset, you can ignore this email — your password will not change.'
		})
	};
}

export function emailChangeTemplate(input: {
	name: string;
	url: string;
	newEmail: string;
}): RenderedEmail {
	return {
		subject: `Confirm your new email address for ${brand.name}`,
		...layout({
			preheader: 'Confirm this address to finish changing your email.',
			heading: 'Confirm your new email address',
			paragraphs: [
				`Hi ${input.name},`,
				`You asked to change the email address on your ${brand.name} account to ${input.newEmail}.`
			],
			action: { label: 'Confirm new email', url: input.url },
			footnote:
				'This link expires in 24 hours. If you did not request this change, you can ignore this email.'
		})
	};
}

export function invitationTemplate(input: {
	organizationName: string;
	inviterName: string;
	role: string;
	url: string;
}): RenderedEmail {
	return {
		subject: `${input.inviterName} invited you to ${input.organizationName} on ${brand.name}`,
		...layout({
			preheader: `Join ${input.organizationName} on ${brand.name}.`,
			heading: `Join ${input.organizationName}`,
			paragraphs: [
				`${input.inviterName} invited you to join ${input.organizationName} as ${input.role === 'admin' ? 'an admin' : 'a member'}.`
			],
			action: { label: 'Accept invitation', url: input.url },
			footnote:
				'This invitation expires in 7 days. If you were not expecting it, you can ignore this email.'
		})
	};
}

export function notificationTemplate(input: {
	name: string;
	title: string;
	body: string;
	url: string | null;
}): RenderedEmail {
	return {
		subject: input.title,
		...layout({
			preheader: input.body || input.title,
			heading: input.title,
			paragraphs: [`Hi ${input.name},`, ...(input.body ? [input.body] : [])],
			action: input.url ? { label: 'Open', url: input.url } : undefined,
			footnote: 'You can change which emails you receive in Settings → Notifications.'
		})
	};
}
