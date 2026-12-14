import { json } from '@sveltejs/kit';
import { isSupportedLocale, LOCALE_COOKIE } from '$lib/i18n';
import { useServices } from '$lib/server/runtime';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, cookies }) => {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON body.' }, { status: 400 });
	}

	const locale =
		typeof body === 'object' && body !== null && 'locale' in body
			? String((body as { locale: unknown }).locale)
			: '';

	if (!isSupportedLocale(locale)) {
		return json({ error: 'Unsupported locale.' }, { status: 400 });
	}

	const { config } = useServices();
	cookies.set(LOCALE_COOKIE, locale, {
		path: '/',
		httpOnly: false,
		sameSite: 'lax',
		secure: config.isProduction,
		maxAge: 365 * 24 * 60 * 60
	});

	return json({ locale });
};
