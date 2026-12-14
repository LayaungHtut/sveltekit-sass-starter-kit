import { error } from '@sveltejs/kit';
import { useServices } from '$lib/server/runtime';
import { isValidStorageKey } from '$lib/server/storage';
import type { RequestHandler } from './$types';

/**
 * Serves stored files (avatars). Keys contain a random UUID and are never reused, so responses
 * can be cached forever. Avatars are intentionally public-by-URL, like most SaaS products; do
 * not store private documents behind this route without adding an authorization check.
 */
export const GET: RequestHandler = async ({ params }) => {
	const { storage } = useServices();
	if (!storage || !isValidStorageKey(params.key)) error(404, 'Not found');
	const file = await storage.get(params.key);
	if (!file) error(404, 'Not found');
	return new Response(file.data as BodyInit, {
		headers: {
			'content-type': file.contentType,
			'content-length': String(file.data.byteLength),
			'cache-control': 'public, max-age=31536000, immutable',
			'x-content-type-options': 'nosniff',
			// Even if a file were misinterpreted, it cannot run scripts or be framed.
			'content-security-policy': "default-src 'none'; sandbox"
		}
	});
};
