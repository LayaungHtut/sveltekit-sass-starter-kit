import { and, asc, desc, eq, ilike, or, type SQL } from 'drizzle-orm';
import type { Database } from '$lib/server/db';
import { memberships, projects, users } from '$lib/server/db/schema';

export interface SearchResults {
	projects: { id: string; name: string; status: string }[];
	members: { userId: string; name: string; email: string }[];
}

function likePattern(query: string): string {
	return `%${query.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/**
 * Organization-scoped search used by the command palette. Both queries are filtered by
 * `organizationId`, so results never cross tenants. For large datasets, replace ILIKE with
 * a `pg_trgm` index or full-text search (see docs/customization.md#search).
 */
export async function searchOrganization(
	db: Database,
	organizationId: string,
	query: string,
	options: { includeMembers: boolean; limit?: number }
): Promise<SearchResults> {
	const q = query.trim().slice(0, 100);
	if (!q) return { projects: [], members: [] };
	const pattern = likePattern(q);
	const limit = options.limit ?? 6;

	const [projectRows, memberRows] = await Promise.all([
		db
			.select({ id: projects.id, name: projects.name, status: projects.status })
			.from(projects)
			.where(
				and(
					eq(projects.organizationId, organizationId),
					or(ilike(projects.name, pattern), ilike(projects.description, pattern)) as SQL
				)
			)
			.orderBy(asc(projects.status), desc(projects.updatedAt))
			.limit(limit),
		options.includeMembers
			? db
					.select({ userId: users.id, name: users.name, email: users.email })
					.from(memberships)
					.innerJoin(users, eq(users.id, memberships.userId))
					.where(
						and(
							eq(memberships.organizationId, organizationId),
							or(ilike(users.name, pattern), ilike(users.email, pattern)) as SQL
						)
					)
					.orderBy(asc(users.name))
					.limit(limit)
			: Promise.resolve([])
	]);
	return { projects: projectRows, members: memberRows };
}
