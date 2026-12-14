import type { Cookies } from '@sveltejs/kit';
import type { AppConfig } from '$lib/server/config';

/**
 * In production the cookie uses the `__Host-` prefix, which browsers only accept when the
 * cookie is Secure, has Path=/ and no Domain — it cannot be set or overwritten by subdomains.
 */
export function sessionCookieName(config: AppConfig): string {
	return config.isProduction ? '__Host-session' : 'session';
}

function isSecure(config: AppConfig): boolean {
	return config.isProduction || config.appUrl.startsWith('https://');
}

export function setSessionCookie(
	cookies: Cookies,
	config: AppConfig,
	token: string,
	expiresAt: Date
): void {
	cookies.set(sessionCookieName(config), token, {
		path: '/',
		httpOnly: true,
		secure: isSecure(config),
		// Lax: the cookie is sent on top-level navigations from other sites (links into the app)
		// but not on cross-site POSTs. SvelteKit additionally checks the Origin of form posts.
		sameSite: 'lax',
		expires: expiresAt
	});
}

export function clearSessionCookie(cookies: Cookies, config: AppConfig): void {
	cookies.delete(sessionCookieName(config), { path: '/', secure: isSecure(config) });
}
