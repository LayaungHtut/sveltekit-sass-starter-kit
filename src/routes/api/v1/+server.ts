import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** GET /api/v1 — discovery document (public). */
export const GET: RequestHandler = () =>
	json({
		data: {
			version: 'v1',
			authentication: 'Bearer API key (Authorization: Bearer sfk_…)',
			documentation: '/docs/api',
			endpoints: [
				'GET /api/v1/me',
				'GET /api/v1/projects',
				'POST /api/v1/projects',
				'GET /api/v1/projects/{id}',
				'PATCH /api/v1/projects/{id}',
				'DELETE /api/v1/projects/{id}'
			]
		}
	});
