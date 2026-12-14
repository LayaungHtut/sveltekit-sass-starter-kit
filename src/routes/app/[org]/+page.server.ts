import { requireOrgContext } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { getDashboard } from '$lib/server/services/dashboard';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const ctx = await requireOrgContext(event);
	const dashboard = await getDashboard(useServices(), ctx);
	return {
		dashboard: {
			...dashboard,
			activity: dashboard.activity?.map((entry) => ({
				id: entry.id,
				action: entry.action,
				actorLabel: entry.actorLabel,
				actorType: entry.actorType,
				resourceType: entry.resourceType,
				metadata: entry.metadata,
				createdAt: entry.createdAt
			}))
		}
	};
};
