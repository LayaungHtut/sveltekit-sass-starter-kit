import { requestMeta, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { exportUserData } from '$lib/server/services/account';
import type { RequestHandler } from './$types';

/** Downloads everything stored about the signed-in user as JSON. */
export const GET: RequestHandler = async (event) => {
	const user = requireUser(event);
	const data = await exportUserData(useServices(), user, requestMeta(event));
	const date = new Date().toISOString().slice(0, 10);
	return new Response(JSON.stringify(data, null, 2), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'content-disposition': `attachment; filename="account-export-${date}.json"`,
			'cache-control': 'private, no-store'
		}
	});
};
