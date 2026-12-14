import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** Cryptographically random, URL-safe token. 32 bytes = 256 bits of entropy. */
export function randomToken(bytes = 32): string {
	return randomBytes(bytes).toString('base64url');
}

/** Hex SHA-256. Used to store high-entropy tokens (sessions, API keys, invitations). */
export function sha256Hex(value: string): string {
	return createHash('sha256').update(value).digest('hex');
}

/** Constant-time string comparison (length is not secret). */
export function safeEqual(a: string, b: string): boolean {
	const bufferA = Buffer.from(a);
	const bufferB = Buffer.from(b);
	return bufferA.length === bufferB.length && timingSafeEqual(bufferA, bufferB);
}
