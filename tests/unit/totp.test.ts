import { describe, expect, it } from 'vitest';
import {
	base32Decode,
	base32Encode,
	buildOtpAuthUri,
	generateRecoveryCodes,
	generateTotpCode,
	generateTotpSecret,
	normalizeRecoveryCode,
	verifyTotpCode
} from '$lib/server/auth/totp';

describe('TOTP & recovery codes', () => {
	it('round-trips Base32 encoding and decoding', () => {
		const raw = new TextEncoder().encode('12345678901234567890');
		const encoded = base32Encode(raw);
		expect(encoded).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
		expect(new TextDecoder().decode(base32Decode(encoded))).toBe('12345678901234567890');
	});

	it('matches RFC 6238 SHA-1 test vector and verifies within ±1 time step', () => {
		const secret = base32Encode(new TextEncoder().encode('12345678901234567890'));
		// RFC 6238 Table 1: T = 59s -> 8-digit 94287082 -> 6-digit 287082
		expect(generateTotpCode(secret, { timestamp: 59_000 })).toBe('287082');

		const now = 1_700_000_000_000;
		const code = generateTotpCode(secret, { timestamp: now });
		expect(verifyTotpCode(secret, code, { timestamp: now })).toBe(true);
		expect(verifyTotpCode(secret, code, { timestamp: now + 30_000 })).toBe(true);
		expect(verifyTotpCode(secret, code, { timestamp: now + 90_000 })).toBe(false);
		expect(verifyTotpCode(secret, 'not-a-code', { timestamp: now })).toBe(false);
	});

	it('builds a valid otpauth:// URI and recovery codes', () => {
		const secret = generateTotpSecret();
		expect(secret).toMatch(/^[A-Z2-7]{32}$/);

		const uri = buildOtpAuthUri({ issuer: 'SaaSForge', accountName: 'ada@example.com', secret });
		expect(uri).toContain('otpauth://totp/SaaSForge:ada%40example.com?');
		expect(uri).toContain(`secret=${secret}`);

		const codes = generateRecoveryCodes(8);
		expect(codes).toHaveLength(8);
		expect(new Set(codes).size).toBe(8);
		expect(codes[0]).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
		expect(normalizeRecoveryCode(` ${codes[0].toLowerCase()} `)).toBe(codes[0].replace('-', ''));
	});
});
