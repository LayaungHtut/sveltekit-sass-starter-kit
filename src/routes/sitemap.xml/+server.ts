import { DOCS } from '$lib/docs';
import type { RequestHandler } from './$types';

export const prerender = true;

/** Public, indexable pages only. The app, API and auth pages are excluded on purpose. */
export const GET: RequestHandler = ({ url }) => {
	const paths = ['/', '/docs', '/terms', '/privacy', ...DOCS.map((doc) => `/docs/${doc.slug}`)];
	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `  <url><loc>${url.origin}${path}</loc></url>`).join('\n')}
</urlset>`;
	return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
};
