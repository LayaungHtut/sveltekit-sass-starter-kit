import type { RequestEvent, RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import type { ApiScope } from '$lib/authz/api-scopes';
import { isAppError, ProviderError, type ErrorCode } from '$lib/server/errors';
import { errorDetails, logProviderError } from '$lib/server/logger';
import { redactPath } from '$lib/server/redact';
import { RATE_LIMITS, type RateLimitResult } from '$lib/server/rate-limit';
import { authenticateApiKey, type AuthenticatedApiKey } from '$lib/server/services/api-keys';
import type { AppServices } from '$lib/server/services/container';
import type { Actor, RequestMeta } from '$lib/server/services/types';

/**
 * API foundation for `/api/v1`.
 *
 *   export const GET = apiRoute({ scopes: ['projects:read'], query: schema }, async ({ auth, query }) =>
 *     ok(await listProjects(…, auth.organization.id, query))
 *   );
 *
 * Every route gets: API-key authentication (Bearer), per-key rate limiting with standard
 * headers, scope checks, Zod validation of query and JSON body, a consistent JSON envelope,
 * request ids, and safe error mapping (no stack traces). See docs/api.md.
 *
 * Envelope:
 *   success → { "data": …, "meta"?: { … } }
 *   error   → { "error": { "code", "message", "details"?, "requestId" } }
 */

export interface ApiContext<Query, Body> {
	event: RequestEvent;
	services: AppServices;
	auth: AuthenticatedApiKey;
	actor: Actor;
	query: Query;
	body: Body;
	meta: RequestMeta;
}

export interface ApiRouteOptions<Q extends z.ZodType | undefined, B extends z.ZodType | undefined> {
	scopes: ApiScope[];
	query?: Q;
	body?: B;
}

type Output<S> = S extends z.ZodType ? z.output<S> : undefined;

export class ApiResponse {
	constructor(
		readonly status: number,
		readonly payload: unknown,
		readonly headers: Record<string, string> = {}
	) {}
}

export function ok(
	data: unknown,
	options: { status?: number; meta?: Record<string, unknown> } = {}
): ApiResponse {
	return new ApiResponse(
		options.status ?? 200,
		options.meta ? { data, meta: options.meta } : { data }
	);
}

export function noContent(): ApiResponse {
	return new ApiResponse(204, null);
}

const MAX_BODY_BYTES = 100 * 1024;

export function apiRoute<
	Q extends z.ZodType | undefined = undefined,
	B extends z.ZodType | undefined = undefined
>(
	options: ApiRouteOptions<Q, B>,
	handler: (context: ApiContext<Output<Q>, Output<B>>) => Promise<ApiResponse>,
	resolveServices?: () => AppServices
): RequestHandler {
	return async (event) => {
		const requestId = event.locals.requestId ?? crypto.randomUUID();
		const services = resolveServices
			? resolveServices()
			: (await import('$lib/server/runtime')).useServices();
		let rateLimit: RateLimitResult | undefined;

		const respond = (response: ApiResponse) => {
			const headers = new Headers({
				'cache-control': 'no-store',
				'x-request-id': requestId,
				...response.headers
			});
			if (rateLimit) {
				headers.set('x-ratelimit-limit', String(rateLimit.limit));
				headers.set('x-ratelimit-remaining', String(rateLimit.remaining));
				headers.set('x-ratelimit-reset', String(Math.ceil(rateLimit.resetAt.getTime() / 1000)));
			}
			if (response.status === 204) return new Response(null, { status: 204, headers });
			headers.set('content-type', 'application/json; charset=utf-8');
			return new Response(JSON.stringify(response.payload), { status: response.status, headers });
		};

		const fail = (
			status: number,
			code: ErrorCode | 'INTERNAL' | 'UNSUPPORTED_MEDIA_TYPE',
			message: string,
			details?: unknown,
			headers?: Record<string, string>
		) =>
			respond(
				new ApiResponse(
					status,
					{ error: { code, message, ...(details === undefined ? {} : { details }), requestId } },
					headers
				)
			);

		const meta: RequestMeta = {
			ip: safeClientAddress(event),
			userAgent: event.request.headers.get('user-agent')?.slice(0, 512) ?? null
		};

		try {
			if (!services.config.features.apiKeys) return fail(404, 'NOT_FOUND', 'Not found.');

			// --- Authentication ---------------------------------------------------------------
			const header = event.request.headers.get('authorization') ?? '';
			const match = /^Bearer\s+(\S+)$/i.exec(header);
			const auth = match ? await authenticateApiKey(services.db, match[1]) : null;
			if (!auth) {
				// Failed attempts are rate limited per IP to slow down key guessing.
				if (meta.ip) {
					const limited = await services.rateLimiter.consume(
						RATE_LIMITS.apiUnauthenticated,
						meta.ip
					);
					if (!limited.allowed) {
						return fail(
							429,
							'RATE_LIMITED',
							'Too many failed authentication attempts.',
							undefined,
							{
								'retry-after': String(limited.retryAfterSeconds)
							}
						);
					}
				}
				return fail(
					401,
					'UNAUTHORIZED',
					match
						? 'Invalid, expired or revoked API key.'
						: 'Missing API key. Send "Authorization: Bearer <key>".',
					undefined,
					{ 'www-authenticate': 'Bearer' }
				);
			}

			// --- Rate limiting --------------------------------------------------------------------
			rateLimit = await services.rateLimiter.consume(RATE_LIMITS.api, auth.id);
			if (!rateLimit.allowed) {
				return fail(429, 'RATE_LIMITED', 'Rate limit exceeded.', undefined, {
					'retry-after': String(rateLimit.retryAfterSeconds)
				});
			}

			// --- Authorization --------------------------------------------------------------------
			const missing = options.scopes.filter((scope) => !auth.scopes.includes(scope));
			if (missing.length > 0) {
				return fail(
					403,
					'FORBIDDEN',
					`This API key is missing the required scope: ${missing.join(', ')}.`,
					{
						requiredScopes: options.scopes
					}
				);
			}

			// --- Input ------------------------------------------------------------------------------
			let query: unknown = undefined;
			if (options.query) {
				const parsed = options.query.safeParse(Object.fromEntries(event.url.searchParams));
				if (!parsed.success) {
					return fail(
						400,
						'VALIDATION_FAILED',
						'Invalid query parameters.',
						z.flattenError(parsed.error)
					);
				}
				query = parsed.data;
			}

			let body: unknown = undefined;
			if (options.body) {
				const contentType = event.request.headers.get('content-type') ?? '';
				if (!contentType.toLowerCase().startsWith('application/json')) {
					return fail(
						415,
						'UNSUPPORTED_MEDIA_TYPE',
						'Send a JSON body with "Content-Type: application/json".'
					);
				}
				const text = await event.request.text();
				if (text.length > MAX_BODY_BYTES) {
					return fail(413, 'BAD_REQUEST', 'Request body is too large.');
				}
				let json: unknown;
				try {
					json = JSON.parse(text);
				} catch {
					return fail(400, 'BAD_REQUEST', 'Malformed JSON body.');
				}
				const parsed = options.body.safeParse(json);
				if (!parsed.success) {
					return fail(
						422,
						'VALIDATION_FAILED',
						'The request body is invalid.',
						z.flattenError(parsed.error)
					);
				}
				body = parsed.data;
			}

			const actor: Actor = {
				type: 'api_key',
				apiKeyId: auth.id,
				label: `${auth.name} (API key)`
			};
			const response = await handler({
				event,
				services,
				auth,
				actor,
				query: query as Output<Q>,
				body: body as Output<B>,
				meta
			});
			return respond(response);
		} catch (error) {
			if (isAppError(error)) {
				if (error instanceof ProviderError) logProviderError(services.logger, error, requestId);
				const fields = error.details?.fields;
				return fail(
					error.status,
					error.code,
					error.message,
					fields ? { fieldErrors: fields } : undefined
				);
			}
			services.logger.error('API request failed', {
				requestId,
				path: redactPath(event.url.pathname),
				method: event.request.method,
				error: errorDetails(error)
			});
			return fail(
				500,
				'INTERNAL',
				'An unexpected error occurred. Quote the request id when contacting support.'
			);
		}
	};
}

function safeClientAddress(event: RequestEvent): string | null {
	try {
		return event.getClientAddress();
	} catch {
		return null;
	}
}
