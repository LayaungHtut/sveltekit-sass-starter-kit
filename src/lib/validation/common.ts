import { z } from 'zod';

/** A required, trimmed string with friendly messages. */
export function requiredText(label: string, { min = 1, max }: { min?: number; max: number }) {
	return z
		.string({ error: `${label} is required.` })
		.trim()
		.min(min, min <= 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`)
		.max(max, `${label} must be at most ${max} characters.`);
}

export const emailSchema = z
	.string({ error: 'Email is required.' })
	.trim()
	.toLowerCase()
	.min(1, 'Email is required.')
	.max(254, 'Email is too long.')
	.pipe(z.email('Enter a valid email address.'));

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * A short list of very common passwords that satisfy the length rule. Following NIST SP 800-63B,
 * we block known-bad passwords instead of imposing composition rules. For stronger protection,
 * check against a breach corpus (e.g. the Have I Been Pwned k-anonymity API) — see docs/security.md.
 */
const COMMON_PASSWORDS = new Set([
	'password1234',
	'password12345',
	'password123456',
	'password123!',
	'passw0rd1234',
	'p@ssw0rd1234',
	'passwordpassword',
	'qwerty123456',
	'qwertyuiop12',
	'qwertyqwerty',
	'1q2w3e4r5t6y',
	'1qaz2wsx3edc',
	'asdfghjkl123',
	'zxcvbnm12345',
	'123456789012',
	'1234567890ab',
	'123123123123',
	'111111111111',
	'000000000000',
	'iloveyou1234',
	'welcome12345',
	'letmein12345',
	'changeme1234',
	'administrator',
	'football1234',
	'baseball1234',
	'monkey123456',
	'dragon123456',
	'sunshine1234',
	'princess1234',
	'trustno11234',
	'superman1234',
	'abcdefghijkl'
]);

const SEQUENCES = [
	'01234567890123456789',
	'abcdefghijklmnopqrstuvwxyz',
	'qwertyuiopasdfghjklzxcvbnm'
];

export function isWeakPassword(password: string): boolean {
	const lower = password.toLowerCase();
	if (COMMON_PASSWORDS.has(lower)) return true;
	if (/^(.)\1+$/.test(lower)) return true;
	return SEQUENCES.some(
		(sequence) => sequence.includes(lower) || [...sequence].reverse().join('').includes(lower)
	);
}

/** Password policy for new passwords. */
export const newPasswordSchema = z
	.string({ error: 'Password is required.' })
	.min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
	.max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters.`)
	.refine((password) => !isWeakPassword(password), {
		error: 'This password is too common or predictable. Choose something harder to guess.'
	});

/** Existing passwords are never re-validated against the policy (it may have changed). */
export const currentPasswordSchema = z
	.string({ error: 'Password is required.' })
	.min(1, 'Password is required.')
	.max(1024, 'Password is too long.');

export const personNameSchema = requiredText('Name', { max: 80 });

/** HTML checkboxes send "on" when checked and nothing when unchecked. */
export const checkboxSchema = z
	.union([z.literal('on'), z.literal('true'), z.literal('false'), z.boolean()])
	.optional()
	.transform((value) => value === 'on' || value === 'true' || value === true);

export const uuidSchema = z.uuid('Invalid identifier.');

export const pageQuerySchema = z.object({
	page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
	pageSize: z.coerce.number().int().min(1).max(100).catch(20).default(20)
});

/** Organization slugs that would collide with app routes or look official. */
export const RESERVED_SLUGS = new Set([
	'admin',
	'api',
	'app',
	'auth',
	'billing',
	'dashboard',
	'dev',
	'docs',
	'help',
	'invitations',
	'invite',
	'login',
	'logout',
	'new',
	'notifications',
	'onboarding',
	'organizations',
	'settings',
	'support',
	'system',
	'www'
]);

export const slugSchema = z
	.string({ error: 'URL is required.' })
	.trim()
	.toLowerCase()
	.min(3, 'Use at least 3 characters.')
	.max(48, 'Use at most 48 characters.')
	.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens.')
	.refine((slug) => !RESERVED_SLUGS.has(slug), { error: 'This URL is reserved. Choose another.' });
