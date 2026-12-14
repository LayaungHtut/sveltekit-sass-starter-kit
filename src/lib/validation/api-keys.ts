import { z } from 'zod';
import { API_SCOPE_NAMES } from '$lib/authz/api-scopes';
import { requiredText } from './common';

export const API_KEY_EXPIRY_OPTIONS = ['30', '90', '365', 'never'] as const;

export const createApiKeySchema = z.object({
	name: requiredText('Name', { max: 64 }),
	scopes: z
		.array(z.enum(API_SCOPE_NAMES as [string, ...string[]]), {
			error: 'Choose at least one scope.'
		})
		.min(1, 'Choose at least one scope.'),
	expiresIn: z.enum(API_KEY_EXPIRY_OPTIONS, { error: 'Choose an expiry.' })
});
