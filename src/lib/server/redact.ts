/**
 * Removes secrets from values before they are logged or written to the audit log.
 * Matching is by key name, so `{ password: '…' }` becomes `{ password: '[REDACTED]' }`.
 */
const SENSITIVE_KEY =
	/pass(word|wd|phrase)?$|secret|token|authorization|cookie|api[-_]?key$|credential|private[-_]?key|signature/i;

const MAX_DEPTH = 6;
const MAX_STRING = 2_000;

export const REDACTED = '[REDACTED]';

export function isSensitiveKey(key: string): boolean {
	return SENSITIVE_KEY.test(key);
}

export function redact(value: unknown, depth = 0): unknown {
	if (value === null || value === undefined) return value;
	if (typeof value === 'string') {
		return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
	}
	if (typeof value !== 'object') return value;
	if (depth >= MAX_DEPTH) return '[Truncated]';
	if (value instanceof Date) return value.toISOString();
	if (value instanceof Error) return serializeError(value);
	if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));

	const result: Record<string, unknown> = {};
	for (const [key, item] of Object.entries(value)) {
		result[key] = isSensitiveKey(key) ? REDACTED : redact(item, depth + 1);
	}
	return result;
}

/**
 * Drizzle wraps failed queries in an error whose message ends with "params: <every bound value>"
 * — password hashes, emails, token hashes, IP addresses. Keep the SQL text, drop the values.
 */
export function safeErrorMessage(message: string): string {
	const index = message.indexOf('\nparams:');
	return index === -1 ? message : `${message.slice(0, index)}\nparams: ${REDACTED}`;
}

/**
 * Serializes an error for logs without leaking query parameters. The stack is rebuilt from its
 * frames because its first line repeats the (unsafe) message. The cause's name, message and
 * database error code are kept; driver fields such as `detail` ("Failing row contains …") are not.
 */
export function serializeError(
	error: Error,
	options: { stack?: boolean } = {},
	depth = 0
): Record<string, unknown> {
	const message = safeErrorMessage(error.message);
	const result: Record<string, unknown> = { name: error.name, message };
	const code = (error as { code?: unknown }).code;
	if (typeof code === 'string') result.code = code;
	if (options.stack && error.stack) {
		const frames = error.stack.split('\n').filter((line) => /^\s+at /.test(line));
		result.stack = [`${error.name}: ${message}`, ...frames].join('\n');
	}
	if (error.cause instanceof Error && depth < 3) {
		result.cause = serializeError(error.cause, {}, depth + 1);
	}
	return result;
}

/**
 * Replaces long random path segments (reset, verification and invitation tokens) so URLs can be
 * logged safely: /reset-password/AbC…xyz → /reset-password/[REDACTED]
 */
export function redactPath(pathname: string): string {
	return pathname.replace(/[A-Za-z0-9_-]{40,}/g, REDACTED);
}
