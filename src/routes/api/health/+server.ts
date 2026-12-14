import { json } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { useServices } from '$lib/server/runtime';
import type { RequestHandler } from './$types';

/**
 * Liveness/readiness probe for load balancers and uptime monitors.
 * Returns 200 when the database answers, 503 otherwise. Reveals no configuration details.
 */
export const GET: RequestHandler = async () => {
	try {
		await useServices().db.execute(sql`select 1`);
		return json({ status: 'ok' }, { headers: { 'cache-control': 'no-store' } });
	} catch {
		return json(
			{ status: 'unavailable' },
			{ status: 503, headers: { 'cache-control': 'no-store' } }
		);
	}
};
