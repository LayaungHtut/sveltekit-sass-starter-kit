import { z } from 'zod';
import { isAuditAction } from '$lib/config/audit';
import { requireOrgContext } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { listAuditLogs } from '$lib/server/services/audit';
import { listMembers } from '$lib/server/services/organizations';
import type { PageServerLoad } from './$types';

const dateString = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.optional()
	.catch(undefined);

const querySchema = z.object({
	action: z
		.string()
		.optional()
		.transform((value) => (value && isAuditAction(value) ? value : undefined))
		.catch(undefined),
	actor: z.uuid().optional().catch(undefined),
	from: dateString,
	to: dateString,
	page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1)
});

export const load: PageServerLoad = async (event) => {
	const ctx = await requireOrgContext(event, 'audit:read');
	const query = querySchema.parse(Object.fromEntries(event.url.searchParams));
	const { db } = useServices();

	const [entries, members] = await Promise.all([
		listAuditLogs(db, {
			organizationId: ctx.organization.id,
			action: query.action,
			actorUserId: query.actor,
			from: query.from ? new Date(`${query.from}T00:00:00Z`) : undefined,
			// Inclusive end date: everything before the start of the following day (UTC).
			to: query.to
				? new Date(new Date(`${query.to}T00:00:00Z`).getTime() + 86_400_000 - 1)
				: undefined,
			page: query.page,
			pageSize: 25
		}),
		listMembers(db, ctx.organization.id)
	]);

	return {
		entries,
		query,
		actors: members.map((member) => ({ id: member.userId, name: member.name }))
	};
};
