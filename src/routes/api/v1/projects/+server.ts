import { projectsCollection } from '$lib/server/api/v1/projects';

// Handlers live in $lib/server/api/v1/projects.ts (shared with the integration tests).
export const { GET, POST } = projectsCollection();
