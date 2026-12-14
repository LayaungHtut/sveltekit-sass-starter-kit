import type { LogLevel } from '$lib/server/config';
import type { ProviderError } from '$lib/server/errors';
import { redact, safeErrorMessage, serializeError } from '$lib/server/redact';

/**
 * Minimal structured logger. Human-readable lines in development, one JSON object per line
 * everywhere else (ready for any log collector). Context objects are redacted.
 * Swap the implementation for pino/winston by keeping the `Logger` interface.
 */
export interface Logger {
	debug(message: string, context?: Record<string, unknown>): void;
	info(message: string, context?: Record<string, unknown>): void;
	warn(message: string, context?: Record<string, unknown>): void;
	error(message: string, context?: Record<string, unknown>): void;
	child(bindings: Record<string, unknown>): Logger;
}

const LEVELS: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export interface LoggerOptions {
	level: LogLevel;
	format: 'pretty' | 'json';
	bindings?: Record<string, unknown>;
	/** Output sink, overridable in tests. */
	write?: (level: LogLevel, line: string) => void;
}

const defaultWrite = (level: LogLevel, line: string) => {
	if (level === 'error') console.error(line);
	else if (level === 'warn') console.warn(line);
	else console.log(line);
};

export function createLogger(options: LoggerOptions): Logger {
	const { level, format, bindings = {}, write = defaultWrite } = options;
	const threshold = LEVELS[level];

	const log = (lvl: LogLevel, message: string, context?: Record<string, unknown>) => {
		if (LEVELS[lvl] < threshold) return;
		const data = redact({ ...bindings, ...context }) as Record<string, unknown>;
		if (format === 'json') {
			write(lvl, JSON.stringify({ time: new Date().toISOString(), level: lvl, message, ...data }));
			return;
		}
		const extras = Object.keys(data).length > 0 ? ` ${JSON.stringify(data)}` : '';
		const time = new Date().toISOString().slice(11, 19);
		write(lvl, `${time} ${lvl.toUpperCase().padEnd(5)} ${message}${extras}`);
	};

	return {
		debug: (message, context) => log('debug', message, context),
		info: (message, context) => log('info', message, context),
		warn: (message, context) => log('warn', message, context),
		error: (message, context) => log('error', message, context),
		child: (childBindings) =>
			createLogger({ ...options, bindings: { ...bindings, ...childBindings } })
	};
}

/**
 * Serialize an unknown thrown value for logging. Keeps the stack for developers but never the
 * bound parameters of a failed query (see `serializeError`).
 */
export function errorDetails(error: unknown): Record<string, unknown> {
	if (error instanceof Error) return serializeError(error, { stack: true });
	return { value: safeErrorMessage(String(error)) };
}

/**
 * Provider failures (billing, email) are shown to users as friendly messages, so they would
 * otherwise never reach the logs. The cause keeps the provider's status and message.
 */
export function logProviderError(logger: Logger, error: ProviderError, requestId?: string): void {
	logger.error('Provider request failed', {
		requestId,
		provider: error.provider,
		message: error.message,
		cause: error.cause instanceof Error ? errorDetails(error.cause) : error.cause
	});
}
