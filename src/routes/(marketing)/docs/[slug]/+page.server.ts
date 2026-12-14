import { error } from '@sveltejs/kit';
import { DOCS, getDoc, renderDoc } from '$lib/docs';
import type { EntryGenerator, PageServerLoad } from './$types';

export const entries: EntryGenerator = () => DOCS.map((doc) => ({ slug: doc.slug }));

export const load: PageServerLoad = ({ params }) => {
	const doc = getDoc(params.slug);
	if (!doc) error(404, 'Not found');
	const rendered = renderDoc(doc.markdown);
	return {
		title: doc.title,
		description: doc.description,
		html: rendered.html,
		headings: rendered.headings
	};
};
