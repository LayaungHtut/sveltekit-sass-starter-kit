import { docNavigation } from '$lib/docs';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	sections: docNavigation().map((section) => ({
		title: section.title,
		docs: section.docs.map(({ slug, title, description }) => ({ slug, title, description }))
	}))
});
