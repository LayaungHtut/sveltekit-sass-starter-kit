import { z } from 'zod';
import {
	projectDescriptionSchema,
	projectNameSchema,
	PROJECT_SORTS,
	PROJECT_STATUS_FILTERS
} from './projects';

/**
 * API schemas are strict: unknown fields and invalid query values are rejected with a clear
 * error instead of being ignored, which surfaces client bugs early and rules out mass
 * assignment of fields like `organizationId`.
 */
export const apiListProjectsQuery = z.strictObject({
	page: z.coerce.number().int().min(1).max(10_000).default(1),
	pageSize: z.coerce.number().int().min(1).max(100).default(20),
	q: z.string().trim().max(100).optional(),
	status: z.enum(PROJECT_STATUS_FILTERS).default('active'),
	sort: z.enum(PROJECT_SORTS).default('updated')
});

export const apiCreateProjectBody = z.strictObject({
	name: projectNameSchema,
	description: projectDescriptionSchema.default('')
});

export const apiUpdateProjectBody = z
	.strictObject({
		name: projectNameSchema.optional(),
		description: projectDescriptionSchema.optional(),
		status: z.enum(['active', 'archived']).optional(),
		/** Optimistic concurrency: the update fails with 409 if the project changed since. */
		version: z.number().int().min(1).optional()
	})
	.refine((body) => Object.keys(body).some((key) => key !== 'version'), {
		error: 'Provide at least one of: name, description, status.'
	});
