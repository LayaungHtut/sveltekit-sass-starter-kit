/**
 * Returns `target` only if it is a same-origin path; otherwise `fallback`.
 * Prevents open redirects through `?redirectTo=https://evil.example` or `//evil.example`.
 */
export function safeRedirectPath(target: string | null | undefined, fallback = '/app'): string {
	if (!target || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) {
		return fallback;
	}
	try {
		const base = 'http://localhost';
		const url = new URL(target, base);
		if (url.origin !== base) return fallback;
		return `${url.pathname}${url.search}${url.hash}`;
	} catch {
		return fallback;
	}
}
