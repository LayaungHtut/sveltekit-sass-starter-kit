import { z } from 'zod';
import { pageQuerySchema, requiredText } from './common';

export const PROJECT_SORTS = ['updated', 'created', 'name'] as const;
export type ProjectSort = (typeof PROJECT_SORTS)[number];

export const PROJECT_STATUS_FILTERS = ['active', 'archived', 'all'] as const;
export type ProjectStatusFilter = (typeof PROJECT_STATUS_FILTERS)[number];

export const projectNameSchema = requiredText('Project name', { max: 120 });
export const projectDescriptionSchema = z
	.string()
	.trim()
	.max(2000, 'Description must be at most 2000 characters.');

export const createProjectSchema = z.object({
	name: projectNameSchema,
	description: projectDescriptionSchema.default('')
});

/** Partial update. `version` enables optimistic concurrency (409 when someone else saved first). */
export const updateProjectSchema = z
	.object({
		name: projectNameSchema.optional(),
		description: projectDescriptionSchema.optional(),
		version: z.coerce.number().int().min(1).optional()
	})
	.refine((data) => data.name !== undefined || data.description !== undefined, {
		error: 'Provide at least one field to update.'
	});

export const listProjectsQuerySchema = pageQuerySchema.extend({
	q: z.string().trim().max(100).optional().catch(undefined),
	status: z.enum(PROJECT_STATUS_FILTERS).catch('active').default('active'),
	sort: z.enum(PROJECT_SORTS).catch('updated').default('updated')
});

export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;
