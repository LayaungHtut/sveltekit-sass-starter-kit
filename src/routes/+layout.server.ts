import { DEFAULT_LOCALE } from '$lib/i18n';
import { takeFlash } from '$lib/server/http/flash';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ cookies, locals }) => {
	return {
		flash: takeFlash(cookies),
		locale: locals.locale ?? DEFAULT_LOCALE
	};
};
