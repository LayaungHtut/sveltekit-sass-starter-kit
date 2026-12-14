import type { Project } from '$lib/server/services/projects';

/**
 * Public API representations. Keep these explicit: adding a database column must never
 * silently expose it through the API.
 */
export function serializeProject(project: Project) {
	return {
		id: project.id,
		name: project.name,
		description: project.description,
		status: project.status,
		version: project.version,
		createdAt: project.createdAt.toISOString(),
		updatedAt: project.updatedAt.toISOString(),
		archivedAt: project.archivedAt?.toISOString() ?? null
	};
}
