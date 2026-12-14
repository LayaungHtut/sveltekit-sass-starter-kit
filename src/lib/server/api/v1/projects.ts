import { apiRoute, noContent, ok } from '$lib/server/api/handler';
import { serializeProject } from '$lib/server/api/serializers';
import { ConflictError } from '$lib/server/errors';
import type { AppServices } from '$lib/server/services/container';
import {
	createProject,
	deleteProject,
	getProject,
	listProjects,
	setProjectArchived,
	updateProject
} from '$lib/server/services/projects';
import {
	apiCreateProjectBody,
	apiListProjectsQuery,
	apiUpdateProjectBody
} from '$lib/validation/api';

/**
 * /api/v1/projects handlers. Defined here (not in the route files) so integration tests can
 * run the exact same handlers against a test database by passing `resolveServices`.
 *
 * Every handler resolves projects with the API key's organization id, so ids that belong to
 * other organizations return 404 exactly like ids that do not exist.
 */
export function projectsCollection(resolveServices?: () => AppServices) {
	return {
		/** GET /api/v1/projects — list projects of the key's organization. */
		GET: apiRoute(
			{ scopes: ['projects:read'], query: apiListProjectsQuery },
			async ({ services, auth, query }) => {
				const result = await listProjects(services.db, auth.organization.id, query);
				return ok(result.items.map(serializeProject), {
					meta: {
						page: result.page,
						pageSize: result.pageSize,
						total: result.total,
						pageCount: result.pageCount
					}
				});
			},
			resolveServices
		),

		/** POST /api/v1/projects — create a project. */
		POST: apiRoute(
			{ scopes: ['projects:write'], body: apiCreateProjectBody },
			async ({ services, auth, actor, body, meta }) => {
				const project = await createProject(
					services,
					{ organizationId: auth.organization.id, actor },
					body,
					meta
				);
				return ok(serializeProject(project), { status: 201 });
			},
			resolveServices
		)
	};
}

export function projectItem(resolveServices?: () => AppServices) {
	return {
		/** GET /api/v1/projects/:id */
		GET: apiRoute(
			{ scopes: ['projects:read'] },
			async ({ services, auth, event }) => {
				const project = await getProject(services.db, auth.organization.id, event.params.id ?? '');
				return ok(serializeProject(project));
			},
			resolveServices
		),

		/** PATCH /api/v1/projects/:id — update fields and/or archive (status: "archived") / restore. */
		PATCH: apiRoute(
			{ scopes: ['projects:write'], body: apiUpdateProjectBody },
			async ({ services, auth, actor, body, event, meta }) => {
				const scope = { organizationId: auth.organization.id, actor };
				const id = event.params.id ?? '';
				const { status, version, ...fields } = body;

				// `version` applies to the request as a whole. Check it once, before any step runs, so
				// a stale request changes nothing (each step below bumps the version itself).
				const current = await getProject(services.db, auth.organization.id, id);
				if (version !== undefined && current.version !== version) {
					throw new ConflictError(
						'This project was changed since you read it. Fetch it again and retry with the new version.'
					);
				}

				// Restore before editing and edit before archiving, so archived projects stay read-only.
				if (status === 'active') await setProjectArchived(services, scope, id, false, meta);
				let project =
					fields.name !== undefined || fields.description !== undefined
						? await updateProject(services, scope, id, fields, meta)
						: await getProject(services.db, auth.organization.id, id);
				if (status === 'archived')
					project = await setProjectArchived(services, scope, id, true, meta);
				return ok(serializeProject(project));
			},
			resolveServices
		),

		/** DELETE /api/v1/projects/:id */
		DELETE: apiRoute(
			{ scopes: ['projects:write'] },
			async ({ services, auth, actor, event, meta }) => {
				await deleteProject(
					services,
					{ organizationId: auth.organization.id, actor },
					event.params.id ?? '',
					meta
				);
				return noContent();
			},
			resolveServices
		)
	};
}

export function meEndpoint(resolveServices?: () => AppServices) {
	/** GET /api/v1/me — describes the calling API key. Useful to verify a key works. */
	return apiRoute(
		{ scopes: [] },
		async ({ auth }) =>
			ok({
				apiKey: { id: auth.id, name: auth.name, prefix: auth.keyPrefix, scopes: auth.scopes },
				organization: auth.organization
			}),
		resolveServices
	);
}
