import { randomUUID } from 'node:crypto';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { building } from '$app/environment';
import { DEFAULT_LOCALE, LOCALE_COOKIE, resolveLocale } from '$lib/i18n';
import { clearSessionCookie, sessionCookieName, setSessionCookie } from '$lib/server/auth/cookies';
import { validateSessionToken } from '$lib/server/auth/sessions';
import { ConfigError } from '$lib/server/config';
import { errorDetails } from '$lib/server/logger';
import { redactPath } from '$lib/server/redact';
import { initRuntime, useServices } from '$lib/server/runtime';

/** Validates configuration and connects to the database before the first request. */
export const init: ServerInit = async () => {
	if (building) return;
	try {
		await initRuntime();
	} catch (error) {
		if (error instanceof ConfigError) {
			console.error(`\n${error.message}\n`);
		}
		throw error;
	}
};

const requestContext: Handle = async ({ event, resolve }) => {
	event.locals.requestId = randomUUID();
	event.locals.locale = building
		? DEFAULT_LOCALE
		: resolveLocale(event.cookies.get(LOCALE_COOKIE), event.request.headers.get('accept-language'));
	event.locals.user = null;
	event.locals.session = null;
	if (!building) await initRuntime();
	const response = await resolve(event, {
		transformPageChunk: ({ html }) =>
			html.replace('<html lang="en">', `<html lang="${event.locals.locale}">`)
	});
	trySetHeader(response, 'x-request-id', event.locals.requestId);
	return response;
};

const authentication: Handle = async ({ event, resolve }) => {
	if (building) return resolve(event);
	const { db, config } = useServices();
	const token = event.cookies.get(sessionCookieName(config));
	if (token) {
		const result = await validateSessionToken(db, token);
		if (result) {
			event.locals.user = result.user;
			event.locals.session = result.session;
			if (result.refreshed)
				setSessionCookie(event.cookies, config, token, result.session.expiresAt);
		} else {
			clearSessionCookie(event.cookies, config);
		}
	}
	return resolve(event);
};

const securityHeaders: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	trySetHeader(response, 'X-Content-Type-Options', 'nosniff');
	trySetHeader(response, 'Referrer-Policy', 'strict-origin-when-cross-origin');
	trySetHeader(response, 'X-Frame-Options', 'DENY');
	trySetHeader(response, 'Cross-Origin-Opener-Policy', 'same-origin');
	trySetHeader(
		response,
		'Permissions-Policy',
		'camera=(), microphone=(), geolocation=(), payment=()'
	);
	if (!building && useServices().config.isProduction && event.url.protocol === 'https:') {
		trySetHeader(response, 'Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	}
	// Signed-in responses are personal: never let a shared cache or the back button serve them.
	if (event.locals.user && !response.headers.has('cache-control')) {
		trySetHeader(response, 'Cache-Control', 'private, no-store');
	}
	return response;
};

export const handle = sequence(requestContext, authentication, securityHeaders);

export const handleError: HandleServerError = ({ error, event, status, message }) => {
	const requestId = event.locals.requestId ?? randomUUID();
	if (status === 404) return { message: 'Not found', requestId };

	try {
		useServices().logger.error('Unhandled error', {
			requestId,
			method: event.request.method,
			path: redactPath(event.url.pathname),
			status,
			error: errorDetails(error)
		});
	} catch {
		console.error('Unhandled error', requestId, JSON.stringify(errorDetails(error)));
	}
	return {
		message: status >= 500 ? 'Something went wrong on our side. Please try again.' : message,
		requestId
	};
};

/** Some responses (e.g. proxied `fetch` results) have immutable headers. */
function trySetHeader(response: Response, name: string, value: string): void {
	try {
		response.headers.set(name, value);
	} catch {
		// Immutable headers — leave the response as is.
	}
}
