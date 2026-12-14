import { desc, eq } from 'drizzle-orm';
import { hasPermission } from '$lib/authz/permissions';
import { projects } from '$lib/server/db/schema';
import { recentOrganizationActivity } from './audit';
import { getOrganizationPlan } from './billing';
import type { AppServices } from './container';
import { countSeats, type OrgContext } from './organizations';
import { projectCounts } from './projects';
import { listApiKeys } from './api-keys';

/**
 * Dashboard overview. Every number here is computed from the database for the current
 * organization — there are no placeholder statistics.
 */
export async function getDashboard(s: AppServices, ctx: OrgContext) {
	const orgId = ctx.organization.id;
	const canSeeActivity = hasPermission(ctx.membership.role, 'audit:read');
	const canManageKeys = hasPermission(ctx.membership.role, 'api-key:manage');

	const [counts, seats, plan, recentProjects, activity, keys] = await Promise.all([
		projectCounts(s.db, orgId),
		countSeats(s.db, orgId),
		getOrganizationPlan(s, s.db, orgId),
		s.db
			.select({
				id: projects.id,
				name: projects.name,
				status: projects.status,
				updatedAt: projects.updatedAt
			})
			.from(projects)
			.where(eq(projects.organizationId, orgId))
			.orderBy(desc(projects.updatedAt))
			.limit(5),
		canSeeActivity ? recentOrganizationActivity(s.db, orgId, 8) : Promise.resolve(null),
		canManageKeys && s.config.features.apiKeys ? listApiKeys(s.db, orgId) : Promise.resolve(null)
	]);

	const activeKeys =
		keys?.filter((key) => !key.revokedAt && (!key.expiresAt || key.expiresAt > new Date()))
			.length ?? null;

	return {
		counts: {
			activeProjects: counts.active,
			archivedProjects: counts.archived,
			members: seats.members,
			pendingInvitations: seats.pendingInvitations,
			activeApiKeys: activeKeys
		},
		plan: { id: plan.plan.id, name: plan.plan.name, limits: plan.limits },
		recentProjects,
		activity,
		checklist: {
			emailVerified: ctx.user.emailVerified,
			hasProject: counts.active + counts.archived > 0,
			hasTeammates: seats.members + seats.pendingInvitations > 1
		}
	};
}
