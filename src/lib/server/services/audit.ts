import { and, count, desc, eq, gte, isNull, lte, type SQL } from 'drizzle-orm';
import type { AuditAction } from '$lib/config/audit';
import type { Database } from '$lib/server/db';
import { auditLogs } from '$lib/server/db/schema';
import { redact } from '$lib/server/redact';
import { pageOffset, paginated, type Paginated } from '$lib/utils/pagination';
import type { Actor, RequestMeta } from './types';

export interface AuditEntryInput {
	/** Organization whose audit log this belongs to; `null` for the actor's personal security log. */
	organizationId: string | null;
	actor: Actor;
	action: AuditAction;
	resource?: { type: string; id: string } | null;
	metadata?: Record<string, unknown>;
	meta?: RequestMeta | null;
}

/**
 * Records an audit entry. Pass the transaction (`tx`) when the audited change runs in one, so
 * the entry is committed or rolled back together with the change it describes.
 */
export async function recordAudit(db: Database, entry: AuditEntryInput): Promise<void> {
	await db.insert(auditLogs).values({
		organizationId: entry.organizationId,
		actorType: entry.actor.type,
		actorUserId: entry.actor.type === 'user' ? entry.actor.userId : null,
		actorApiKeyId: entry.actor.type === 'api_key' ? entry.actor.apiKeyId : null,
		actorLabel: entry.actor.label,
		action: entry.action,
		resourceType: entry.resource?.type ?? null,
		resourceId: entry.resource?.id ?? null,
		metadata: (redact(entry.metadata ?? {}) as Record<string, unknown>) ?? {},
		ipAddress: entry.meta?.ip ?? null,
		userAgent: entry.meta?.userAgent ?? null
	});
}

export type AuditLogEntry = typeof auditLogs.$inferSelect;

export interface AuditLogQuery {
	organizationId: string;
	action?: string;
	actorUserId?: string;
	from?: Date;
	to?: Date;
	page: number;
	pageSize: number;
}

export async function listAuditLogs(
	db: Database,
	query: AuditLogQuery
): Promise<Paginated<AuditLogEntry>> {
	const conditions: SQL[] = [eq(auditLogs.organizationId, query.organizationId)];
	if (query.action) conditions.push(eq(auditLogs.action, query.action));
	if (query.actorUserId) conditions.push(eq(auditLogs.actorUserId, query.actorUserId));
	if (query.from) conditions.push(gte(auditLogs.createdAt, query.from));
	if (query.to) conditions.push(lte(auditLogs.createdAt, query.to));
	const where = and(...conditions);
	const { limit, offset } = pageOffset(query.page, query.pageSize);

	const [items, [{ total }]] = await Promise.all([
		db
			.select()
			.from(auditLogs)
			.where(where)
			.orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
			.limit(limit)
			.offset(offset),
		db.select({ total: count() }).from(auditLogs).where(where)
	]);
	return paginated(items, total, query.page, limit);
}

/** The user's personal security log: account-level events that belong to no organization. */
export async function listSecurityEvents(
	db: Database,
	userId: string,
	options: { page: number; pageSize: number }
): Promise<Paginated<AuditLogEntry>> {
	const where = and(isNull(auditLogs.organizationId), eq(auditLogs.actorUserId, userId));
	const { limit, offset } = pageOffset(options.page, options.pageSize);
	const [items, [{ total }]] = await Promise.all([
		db
			.select()
			.from(auditLogs)
			.where(where)
			.orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
			.limit(limit)
			.offset(offset),
		db.select({ total: count() }).from(auditLogs).where(where)
	]);
	return paginated(items, total, options.page, limit);
}

/** Most recent entries for the dashboard's activity feed. */
export async function recentOrganizationActivity(db: Database, organizationId: string, limit = 8) {
	return db
		.select()
		.from(auditLogs)
		.where(eq(auditLogs.organizationId, organizationId))
		.orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
		.limit(limit);
}
