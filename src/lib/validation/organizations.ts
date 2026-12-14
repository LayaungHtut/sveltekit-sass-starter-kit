import { z } from 'zod';
import { INVITABLE_ROLES, ROLES } from '$lib/authz/roles';
import { emailSchema, requiredText, slugSchema } from './common';

export const organizationNameSchema = requiredText('Organization name', { min: 2, max: 64 });

export const createOrganizationSchema = z.object({
	name: organizationNameSchema,
	/** Optional: generated from the name when omitted. */
	slug: z.preprocess((value) => (value === '' ? undefined : value), slugSchema.optional())
});

export const updateOrganizationSchema = z.object({
	name: organizationNameSchema,
	slug: slugSchema
});

export const deleteOrganizationSchema = z.object({
	confirmation: z.string({ error: 'Type the organization URL to confirm.' }).trim()
});

export const inviteMemberSchema = z.object({
	email: emailSchema,
	role: z.enum(INVITABLE_ROLES, { error: 'Choose a role.' })
});

export const changeRoleSchema = z.object({
	membershipId: z.uuid('Invalid member.'),
	role: z.enum(ROLES, { error: 'Choose a role.' })
});
