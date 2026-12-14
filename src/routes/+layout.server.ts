import { takeFlash } from '$lib/server/http/flash';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ cookies }) => {
	return { flash: takeFlash(cookies) };
};
