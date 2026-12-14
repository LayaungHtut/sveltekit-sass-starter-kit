/**
 * Builds a query string from values, skipping empty ones and defaults:
 * buildQuery({ q: 'api', page: 1, status: 'active' }, { page: 1, status: 'active' }) → "q=api"
 */
export function buildQuery(
	values: Record<string, string | number | null | undefined>,
	defaults: Record<string, string | number> = {}
): string {
	const entries = Object.entries(values).filter(
		([key, value]) =>
			value !== undefined && value !== null && value !== '' && value !== defaults[key]
	);
	return new URLSearchParams(entries.map(([key, value]) => [key, String(value)])).toString();
}
