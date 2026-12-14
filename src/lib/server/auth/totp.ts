import { createHmac, randomBytes } from 'node:crypto';
import { safeEqual } from '$lib/server/crypto';

/**
 * RFC 6238 / RFC 4226 Time-based One-Time Passwords (TOTP) and Base32 encoding.
 * Uses only `node:crypto` — zero external dependencies.
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(bytes: Uint8Array): string {
	let bits = 0;
	let value = 0;
	let output = '';
	for (const byte of bytes) {
		value = (value << 8) | byte;
		bits += 8;
		while (bits >= 5) {
			output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
			bits -= 5;
		}
	}
	if (bits > 0) {
		output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
	}
	return output;
}

export function base32Decode(input: string): Uint8Array {
	const cleaned = input.replace(/=+$/g, '').replace(/\s+/g, '').toUpperCase();
	let bits = 0;
	let value = 0;
	const bytes: number[] = [];
	for (const char of cleaned) {
		const idx = BASE32_ALPHABET.indexOf(char);
		if (idx === -1) throw new Error('Invalid Base32 character');
		value = (value << 5) | idx;
		bits += 5;
		if (bits >= 8) {
			bytes.push((value >>> (bits - 8)) & 0xff);
			bits -= 8;
		}
	}
	return new Uint8Array(bytes);
}

/** Generates a 160-bit Base32 TOTP secret (standard for Google Authenticator / 1Password / Authy). */
export function generateTotpSecret(byteLength = 20): string {
	return base32Encode(randomBytes(byteLength));
}

export interface TotpOptions {
	timestamp?: number;
	stepSeconds?: number;
	digits?: number;
}

/** Generates an RFC 6238 6-digit TOTP code for a given Base32 secret and timestamp. */
export function generateTotpCode(secret: string, options: TotpOptions = {}): string {
	const timestamp = options.timestamp ?? Date.now();
	const stepSeconds = options.stepSeconds ?? 30;
	const digits = options.digits ?? 6;
	const counter = Math.floor(timestamp / 1000 / stepSeconds);

	const counterBuffer = Buffer.alloc(8);
	counterBuffer.writeBigUInt64BE(BigInt(counter));

	const key = base32Decode(secret);
	const hmac = createHmac('sha1', key).update(counterBuffer).digest();
	const offset = hmac[hmac.length - 1] & 0x0f;
	const binary =
		((hmac[offset] & 0x7f) << 24) |
		((hmac[offset + 1] & 0xff) << 16) |
		((hmac[offset + 2] & 0xff) << 8) |
		(hmac[offset + 3] & 0xff);

	return String(binary % 10 ** digits).padStart(digits, '0');
}

/**
 * Verifies a 6-digit TOTP code within `±window` time steps (default ±1 = ±30s clock skew).
 */
export function verifyTotpCode(
	secret: string,
	code: string,
	options: TotpOptions & { window?: number } = {}
): boolean {
	const normalized = code.replace(/[\s-]+/g, '');
	const digits = options.digits ?? 6;
	if (!new RegExp(`^\\d{${digits}}$`).test(normalized)) return false;

	const timestamp = options.timestamp ?? Date.now();
	const stepSeconds = options.stepSeconds ?? 30;
	const window = options.window ?? 1;

	for (let delta = -window; delta <= window; delta++) {
		const candidate = generateTotpCode(secret, {
			timestamp: timestamp + delta * stepSeconds * 1000,
			stepSeconds,
			digits
		});
		if (safeEqual(candidate, normalized)) return true;
	}
	return false;
}

/** Builds an `otpauth://totp/...` provisioning URI compatible with authenticator apps. */
export function buildOtpAuthUri(params: {
	issuer: string;
	accountName: string;
	secret: string;
}): string {
	const label = `${encodeURIComponent(params.issuer)}:${encodeURIComponent(params.accountName)}`;
	const query = new URLSearchParams({
		secret: params.secret,
		issuer: params.issuer,
		algorithm: 'SHA1',
		digits: '6',
		period: '30'
	});
	return `otpauth://totp/${label}?${query.toString()}`;
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generates human-readable single-use recovery codes (e.g. `ABCD-EFGH`). */
export function generateRecoveryCodes(count = 8): string[] {
	const codes: string[] = [];
	for (let i = 0; i < count; i++) {
		const bytes = randomBytes(8);
		let raw = '';
		for (const byte of bytes) raw += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length];
		codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
	}
	return codes;
}

export function normalizeRecoveryCode(code: string): string {
	return code.replace(/[\s-]+/g, '').toUpperCase();
}
