/**
 * Scopes an API key can be granted. Endpoints declare the scopes they require in their
 * `apiHandler({ scopes })` definition. Add a scope here when you add an API resource.
 */
export const API_SCOPES = {
	'projects:read': 'List and read projects',
	'projects:write': 'Create, update, archive and delete projects'
} as const;

export type ApiScope = keyof typeof API_SCOPES;

export const API_SCOPE_NAMES = Object.keys(API_SCOPES) as ApiScope[];

export function isApiScope(value: string): value is ApiScope {
	return Object.hasOwn(API_SCOPES, value);
}
