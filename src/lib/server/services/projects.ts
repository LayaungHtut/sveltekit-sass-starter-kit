import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import type { Database } from '$lib/server/db';
import { auditLogs, organizations, projects, users } from '$lib/server/db/schema';
import { ConflictError, NotFoundError } from '$lib/server/errors';
import type { ListProjectsQuery } from '$lib/validation/projects';
import { pageOffset, paginated, type Paginated } from '$lib/utils/pagination';
import { recordAudit } from './audit';
import { assertWithinLimit } from './billing';
import type { AppServices } from './container';
import { notifyUser } from './notifications';
import { lockOrganization } from './organizations';
import { actorUserId, type Actor, type RequestMeta } from './types';

/**
 * Projects — the reference implementation of a tenant-owned resource.
 *
 * Patterns to copy into your own modules:
 *  1. Every function takes `organizationId` and every query filters on it. An id from another
 *     organization behaves exactly like an id that does not exist (404), so ids leak nothing.
 *  2. Writes run in a transaction together with their audit entry.
 *  3. Plan limits are checked while holding the organization lock (no race past the limit).
 *  4. Updates can carry the `version` the client saw; a stale version returns 409 instead of
 *     silently overwriting a teammate's change.
 *  5. Permission checks happen at the edge (route/API) before these functions are called.
 */

export type Project = typeof projects.$inferSelect;

export interface ProjectScope {
	organizationId: string;
	actor: Actor;
}

/** Escapes LIKE wildcards so user input is matched literally. */
function likePattern(query: string): string {
	return `%${query.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

export async function listProjects(
	db: Database,
	organizationId: string,
	query: ListProjectsQuery
): Promise<Paginated<Project>> {
	const conditions: SQL[] = [eq(projects.organizationId, organizationId)];
	if (query.status !== 'all') conditions.push(eq(projects.status, query.status));
	if (query.q) {
		const pattern = likePattern(query.q);
		conditions.push(or(ilike(projects.name, pattern), ilike(projects.description, pattern)) as SQL);
	}
	const where = and(...conditions);
	const orderBy =
		query.sort === 'name'
			? [asc(sql`lower(${projects.name})`), asc(projects.id)]
			: query.sort === 'created'
				? [desc(projects.createdAt), desc(projects.id)]
				: [desc(projects.updatedAt), desc(projects.id)];
	const { limit, offset } = pageOffset(query.page, query.pageSize);

	const [items, [{ total }]] = await Promise.all([
		db
			.select()
			.from(projects)
			.where(where)
			.orderBy(...orderBy)
			.limit(limit)
			.offset(offset),
		db.select({ total: count() }).from(projects).where(where)
	]);
	return paginated(items, total, query.page, limit);
}

export async function getProject(
	db: Database,
	organizationId: string,
	projectId: string
): Promise<Project> {
	if (!isUuid(projectId)) throw new NotFoundError('Project not found.');
	const [project] = await db
		.select()
		.from(projects)
		.where(and(eq(projects.id, projectId), eq(projects.organizationId, organizationId)))
		.limit(1);
	if (!project) throw new NotFoundError('Project not found.');
	return project;
}

async function countActiveProjects(db: Database, organizationId: string): Promise<number> {
	const [{ total }] = await db
		.select({ total: count() })
		.from(projects)
		.where(and(eq(projects.organizationId, organizationId), eq(projects.status, 'active')));
	return total;
}

export async function projectCounts(db: Database, organizationId: string) {
	const rows = await db
		.select({ status: projects.status, total: count() })
		.from(projects)
		.where(eq(projects.organizationId, organizationId))
		.groupBy(projects.status);
	return {
		active: rows.find((row) => row.status === 'active')?.total ?? 0,
		archived: rows.find((row) => row.status === 'archived')?.total ?? 0
	};
}

export async function createProject(
	s: AppServices,
	scope: ProjectScope,
	input: { name: string; description: string },
	meta: RequestMeta
): Promise<Project> {
	return s.db.transaction(async (tx) => {
		await lockOrganization(tx, scope.organizationId);
		await assertWithinLimit(
			s,
			tx,
			scope.organizationId,
			'projects',
			await countActiveProjects(tx, scope.organizationId)
		);

		const [project] = await tx
			.insert(projects)
			.values({
				organizationId: scope.organizationId,
				name: input.name,
				description: input.description,
				createdByUserId: actorUserId(scope.actor)
			})
			.returning();
		await recordAudit(tx, {
			organizationId: scope.organizationId,
			actor: scope.actor,
			action: 'project.created',
			resource: { type: 'project', id: project.id },
			metadata: { name: project.name },
			meta
		});
		return project;
	});
}

export async function updateProject(
	s: AppServices,
	scope: ProjectScope,
	projectId: string,
	input: { name?: string; description?: string; version?: number },
	meta: RequestMeta
): Promise<Project> {
	const archivedError = () =>
		new ConflictError('Archived projects are read-only. Restore the project to edit it.');
	const current = await getProject(s.db, scope.organizationId, projectId);
	if (current.status === 'archived') throw archivedError();

	return s.db.transaction(async (tx) => {
		const conditions: SQL[] = [
			eq(projects.id, current.id),
			eq(projects.organizationId, scope.organizationId),
			// Re-checked in the UPDATE itself: the project may have been archived meanwhile.
			eq(projects.status, 'active')
		];
		if (input.version !== undefined) conditions.push(eq(projects.version, input.version));

		const [updated] = await tx
			.update(projects)
			.set({
				...(input.name !== undefined && { name: input.name }),
				...(input.description !== undefined && { description: input.description }),
				version: sql`${projects.version} + 1`
			})
			.where(and(...conditions))
			.returning();
		if (!updated) {
			const latest = await getProject(tx, scope.organizationId, current.id);
			if (latest.status === 'archived') throw archivedError();
			throw new ConflictError(
				'This project was changed by someone else while you were editing. Reload to see the latest version.'
			);
		}

		const changed = (['name', 'description'] as const).filter(
			(field) => input[field] !== undefined && input[field] !== current[field]
		);
		await recordAudit(tx, {
			organizationId: scope.organizationId,
			actor: scope.actor,
			action: 'project.updated',
			resource: { type: 'project', id: updated.id },
			metadata: {
				name: updated.name,
				changed,
				...(changed.includes('name') && { previousName: current.name })
			},
			meta
		});
		return updated;
	});
}

export async function setProjectArchived(
	s: AppServices,
	scope: ProjectScope,
	projectId: string,
	archived: boolean,
	meta: RequestMeta
): Promise<Project> {
	const project = await s.db.transaction(async (tx) => {
		const current = await getProject(tx, scope.organizationId, projectId);
		if ((current.status === 'archived') === archived) return current;
		if (!archived) {
			// Restoring makes the project active again, so it counts against the plan.
			await lockOrganization(tx, scope.organizationId);
			await assertWithinLimit(
				s,
				tx,
				scope.organizationId,
				'projects',
				await countActiveProjects(tx, scope.organizationId)
			);
		}
		const [updated] = await tx
			.update(projects)
			.set({
				status: archived ? 'archived' : 'active',
				archivedAt: archived ? new Date() : null,
				version: sql`${projects.version} + 1`
			})
			.where(and(eq(projects.id, current.id), eq(projects.organizationId, scope.organizationId)))
			.returning();
		await recordAudit(tx, {
			organizationId: scope.organizationId,
			actor: scope.actor,
			action: archived ? 'project.archived' : 'project.restored',
			resource: { type: 'project', id: updated.id },
			metadata: { name: updated.name },
			meta
		});
		return updated;
	});

	if (archived) await notifyCreator(s, scope, project, 'archived');
	return project;
}

export async function deleteProject(
	s: AppServices,
	scope: ProjectScope,
	projectId: string,
	meta: RequestMeta
): Promise<void> {
	const deleted = await s.db.transaction(async (tx) => {
		const current = await getProject(tx, scope.organizationId, projectId);
		await tx
			.delete(projects)
			.where(and(eq(projects.id, current.id), eq(projects.organizationId, scope.organizationId)));
		await recordAudit(tx, {
			organizationId: scope.organizationId,
			actor: scope.actor,
			action: 'project.deleted',
			resource: { type: 'project', id: current.id },
			metadata: { name: current.name },
			meta
		});
		return current;
	});
	await notifyCreator(s, scope, deleted, 'deleted');
}

/** Lets the person who created a project know when a teammate archives or deletes it. */
async function notifyCreator(
	s: AppServices,
	scope: ProjectScope,
	project: Project,
	verb: 'archived' | 'deleted'
) {
	const actorId = actorUserId(scope.actor);
	if (!project.createdByUserId || project.createdByUserId === actorId) return;
	await notifyUser(s, project.createdByUserId, {
		organizationId: scope.organizationId,
		category: 'projects',
		type: `project.${verb}`,
		title: `Project “${project.name}” was ${verb}`,
		body: `${scope.actor.label} ${verb} a project you created.`,
		link:
			verb === 'archived'
				? `/app/${await organizationSlug(s.db, scope.organizationId)}/projects/${project.id}`
				: null
	});
}

async function organizationSlug(db: Database, organizationId: string): Promise<string> {
	const [row] = await db
		.select({ slug: organizations.slug })
		.from(organizations)
		.where(eq(organizations.id, organizationId));
	return row?.slug ?? '';
}

export function isUuid(value: string): boolean {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/** Name of the user who created the project (null if unknown or deleted). */
export async function projectCreatorName(db: Database, project: Project): Promise<string | null> {
	if (!project.createdByUserId) return null;
	const [row] = await db
		.select({ name: users.name })
		.from(users)
		.where(eq(users.id, project.createdByUserId));
	return row?.name ?? null;
}

/** Audit entries about one project, newest first. */
export async function projectHistory(
	db: Database,
	organizationId: string,
	projectId: string,
	limit = 20
) {
	return db
		.select({
			id: auditLogs.id,
			action: auditLogs.action,
			actorLabel: auditLogs.actorLabel,
			metadata: auditLogs.metadata,
			createdAt: auditLogs.createdAt
		})
		.from(auditLogs)
		.where(
			and(
				eq(auditLogs.organizationId, organizationId),
				eq(auditLogs.resourceType, 'project'),
				eq(auditLogs.resourceId, projectId)
			)
		)
		.orderBy(desc(auditLogs.createdAt))
		.limit(limit);
}
