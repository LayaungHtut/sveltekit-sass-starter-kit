import { permissionsFor } from '$lib/authz/permissions';
import { requireOrgContext } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { touchMembership } from '$lib/server/services/organizations';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async (event) => {
	const ctx = await requireOrgContext(event);
	// Remember this organization so /app opens it next time (throttled to one write a minute).
	await touchMembership(useServices().db, ctx.membership);
	return {
		organization: {
			id: ctx.organization.id,
			name: ctx.organization.name,
			slug: ctx.organization.slug
		},
		role: ctx.membership.role,
		permissions: permissionsFor(ctx.membership.role)
	};
};
