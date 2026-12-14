/**
 * Application errors.
 *
 * Services throw these; the edges translate them:
 *  - form actions → `fail(status, { message, errors })`   (see src/lib/server/http/actions.ts)
 *  - API routes   → JSON error envelope                    (see src/lib/server/api/handler.ts)
 *  - page loads   → SvelteKit `error(status, message)`
 *
 * Messages of `AppError`s are written for end users. Anything that is *not* an `AppError`
 * is treated as unexpected: logged with its stack and shown to users as a generic message.
 */
export type ErrorCode =
	| 'BAD_REQUEST'
	| 'VALIDATION_FAILED'
	| 'UNAUTHORIZED'
	| 'FORBIDDEN'
	| 'NOT_FOUND'
	| 'CONFLICT'
	| 'RATE_LIMITED'
	| 'PLAN_LIMIT_REACHED'
	| 'FEATURE_DISABLED'
	| 'PROVIDER_ERROR'
	| 'NOT_CONFIGURED'
	| 'SERVICE_BUSY';

export type FieldErrors = Record<string, string[] | undefined>;

export class AppError extends Error {
	constructor(
		public readonly code: ErrorCode,
		message: string,
		public readonly status: number,
		public readonly details?: Record<string, unknown>
	) {
		super(message);
		this.name = new.target.name;
	}
}

export class BadRequestError extends AppError {
	constructor(message = 'The request could not be understood.') {
		super('BAD_REQUEST', message, 400);
	}
}

export class ValidationError extends AppError {
	constructor(
		public readonly fieldErrors: FieldErrors,
		message = 'Please correct the highlighted fields.'
	) {
		super('VALIDATION_FAILED', message, 422, { fields: fieldErrors });
	}
}

export class UnauthorizedError extends AppError {
	constructor(message = 'You need to sign in to continue.') {
		super('UNAUTHORIZED', message, 401);
	}
}

export class ForbiddenError extends AppError {
	constructor(message = 'You do not have permission to do that.') {
		super('FORBIDDEN', message, 403);
	}
}

export class NotFoundError extends AppError {
	constructor(message = 'Not found.') {
		super('NOT_FOUND', message, 404);
	}
}

export class ConflictError extends AppError {
	constructor(message: string, fieldErrors?: FieldErrors) {
		super('CONFLICT', message, 409, fieldErrors ? { fields: fieldErrors } : undefined);
	}
}

export class RateLimitError extends AppError {
	constructor(public readonly retryAfterSeconds: number) {
		super(
			'RATE_LIMITED',
			`Too many attempts. Please try again in ${formatWait(retryAfterSeconds)}.`,
			429,
			{ retryAfterSeconds }
		);
	}
}

export class PlanLimitError extends AppError {
	constructor(resource: string, limit: number) {
		super(
			'PLAN_LIMIT_REACHED',
			`Your plan allows ${limit} ${resource}. Upgrade your plan or free up capacity to add more.`,
			403,
			{ resource, limit }
		);
	}
}

export class FeatureDisabledError extends AppError {
	constructor(feature: string) {
		super('FEATURE_DISABLED', `The ${feature} feature is not enabled.`, 404, { feature });
	}
}

export class NotConfiguredError extends AppError {
	constructor(message: string) {
		super('NOT_CONFIGURED', message, 503);
	}
}

/** The server is shedding load (e.g. too many password hashes queued). Safe to retry. */
export class ServiceBusyError extends AppError {
	constructor(public readonly retryAfterSeconds = 5) {
		super(
			'SERVICE_BUSY',
			'The service is busy right now. Please try again in a few seconds.',
			503,
			{ retryAfterSeconds }
		);
	}
}

/** An external provider (email, billing, …) failed. The message is safe to show. */
export class ProviderError extends AppError {
	constructor(
		public readonly provider: string,
		message: string,
		public readonly cause?: unknown
	) {
		super('PROVIDER_ERROR', message, 502, { provider });
	}
}

export function isAppError(error: unknown): error is AppError {
	return error instanceof AppError;
}

/** Field errors carried by an AppError, if any. */
export function fieldErrorsOf(error: AppError): FieldErrors | undefined {
	if (error instanceof ValidationError) return error.fieldErrors;
	const fields = error.details?.fields;
	return fields && typeof fields === 'object' ? (fields as FieldErrors) : undefined;
}

/** PostgreSQL unique_violation. Works for both postgres.js and PGlite errors. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
	const candidate = findPgError(error);
	if (candidate?.code !== '23505') return false;
	return constraint
		? candidate.constraint === constraint || candidate.constraint_name === constraint
		: true;
}

interface PgErrorLike {
	code?: string;
	constraint?: string;
	constraint_name?: string;
}

function findPgError(error: unknown, depth = 0): PgErrorLike | null {
	if (!error || typeof error !== 'object' || depth > 3) return null;
	const candidate = error as PgErrorLike & { cause?: unknown };
	if (typeof candidate.code === 'string') return candidate;
	return findPgError(candidate.cause, depth + 1);
}

function formatWait(seconds: number): string {
	if (seconds < 60) return `${seconds} second${seconds === 1 ? '' : 's'}`;
	const minutes = Math.ceil(seconds / 60);
	return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}
