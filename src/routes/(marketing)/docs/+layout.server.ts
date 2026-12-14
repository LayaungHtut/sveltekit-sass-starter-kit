import { docNavigation } from '$lib/docs';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => ({
	docsNav: docNavigation().map((section) => ({
		title: section.title,
		docs: section.docs.map((doc) => ({ slug: doc.slug, title: doc.title }))
	}))
});
