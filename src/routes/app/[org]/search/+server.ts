import { json } from '@sveltejs/kit';
import { hasPermission } from '$lib/authz/permissions';
import { requireOrgContext } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { searchOrganization } from '$lib/server/services/search';
import type { RequestHandler } from './$types';

/** Command palette search. Session-authenticated; results are scoped to the member's organization. */
export const GET: RequestHandler = async (event) => {
	const ctx = await requireOrgContext(event, 'project:read');
	const results = await searchOrganization(
		useServices().db,
		ctx.organization.id,
		event.url.searchParams.get('q') ?? '',
		{
			includeMembers:
				hasPermission(ctx.membership.role, 'member:read') &&
				useServices().config.features.organizations
		}
	);
	return json(results, { headers: { 'cache-control': 'private, no-store' } });
};
