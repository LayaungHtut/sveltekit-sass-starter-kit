import { requireOrgContext } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { listProjects, projectCounts } from '$lib/server/services/projects';
import { listProjectsQuerySchema } from '$lib/validation/projects';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const ctx = await requireOrgContext(event, 'project:read');
	// Invalid query parameters fall back to defaults instead of erroring (see the schema's .catch()).
	const query = listProjectsQuerySchema.parse(Object.fromEntries(event.url.searchParams));
	const { db } = useServices();
	const [projects, counts] = await Promise.all([
		listProjects(db, ctx.organization.id, query),
		projectCounts(db, ctx.organization.id)
	]);
	return { projects, counts, query };
};
