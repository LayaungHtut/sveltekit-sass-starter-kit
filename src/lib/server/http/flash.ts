import type { Cookies } from '@sveltejs/kit';

/**
 * One-time messages that survive a redirect ("Project deleted"). Stored in a short-lived
 * cookie, read and cleared by the root layout, and shown as a toast.
 */
export interface FlashMessage {
	type: 'success' | 'error' | 'info';
	message: string;
}

const COOKIE = 'flash';

export function setFlash(cookies: Cookies, flash: FlashMessage): void {
	cookies.set(COOKIE, JSON.stringify(flash), {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: 60
	});
}

export function takeFlash(cookies: Cookies): FlashMessage | null {
	const raw = cookies.get(COOKIE);
	if (!raw) return null;
	cookies.delete(COOKIE, { path: '/' });
	try {
		const parsed = JSON.parse(raw) as Partial<FlashMessage>;
		if (
			(parsed.type === 'success' || parsed.type === 'error' || parsed.type === 'info') &&
			typeof parsed.message === 'string'
		) {
			return { type: parsed.type, message: parsed.message.slice(0, 300) };
		}
	} catch {
		// Ignore malformed cookies.
	}
	return null;
}
