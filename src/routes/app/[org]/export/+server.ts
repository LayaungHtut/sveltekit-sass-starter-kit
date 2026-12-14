import { requestMeta, requireOrgContext } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { exportOrganizationData } from '$lib/server/services/account';
import type { RequestHandler } from './$types';

/** Downloads the organization's data as JSON (owners and admins). */
export const GET: RequestHandler = async (event) => {
	const ctx = await requireOrgContext(event, 'organization:export');
	const data = await exportOrganizationData(
		useServices(),
		{ organizationId: ctx.organization.id, actor: ctx.user },
		requestMeta(event)
	);
	const date = new Date().toISOString().slice(0, 10);
	return new Response(JSON.stringify(data, null, 2), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'content-disposition': `attachment; filename="${ctx.organization.slug}-export-${date}.json"`,
			'cache-control': 'private, no-store'
		}
	});
};
