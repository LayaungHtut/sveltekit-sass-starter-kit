import { redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { PLAN_IDS, PLANS } from '$lib/config/plans';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireFeature, requireOrgContext } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { listApiKeys } from '$lib/server/services/api-keys';
import {
	getOrganizationPlan,
	openBillingPortal,
	startCheckout
} from '$lib/server/services/billing';
import { countSeats } from '$lib/server/services/organizations';
import { projectCounts } from '$lib/server/services/projects';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	requireFeature('billing');
	const ctx = await requireOrgContext(event, 'billing:read');
	const s = useServices();
	const orgId = ctx.organization.id;
	const [plan, counts, seats, keys] = await Promise.all([
		getOrganizationPlan(s, s.db, orgId),
		projectCounts(s.db, orgId),
		countSeats(s.db, orgId),
		listApiKeys(s.db, orgId)
	]);
	const now = Date.now();
	return {
		plan: plan.plan,
		subscription: plan.subscription && {
			status: plan.subscription.status,
			provider: plan.subscription.provider,
			currentPeriodEnd: plan.subscription.currentPeriodEnd,
			cancelAtPeriodEnd: plan.subscription.cancelAtPeriodEnd,
			hasCustomer: Boolean(plan.subscription.providerCustomerId)
		},
		limits: plan.limits,
		usage: {
			projects: counts.active,
			members: seats.members + seats.pendingInvitations,
			apiKeys: keys.filter((k) => !k.revokedAt && (!k.expiresAt || k.expiresAt.getTime() > now))
				.length
		},
		plans: PLAN_IDS.map((id) => PLANS[id]),
		provider: { name: s.billing.name, configured: s.billing.configured },
		checkout: event.url.searchParams.get('checkout')
	};
};

export const actions: Actions = {
	// Plain form posts (no use:enhance): the response redirects the browser to the provider.
	checkout: async (event) => {
		requireFeature('billing');
		const ctx = await requireOrgContext(event, 'billing:manage');
		const parsed = parseForm(z.object({ planId: z.string() }), await event.request.formData());
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			startCheckout(
				useServices(),
				{
					organizationId: ctx.organization.id,
					organizationSlug: ctx.organization.slug,
					planId: parsed.data.planId,
					actor: ctx.actor,
					customerEmail: ctx.user.email
				},
				requestMeta(event)
			)
		);
		if (isFailure(result)) return result;
		redirect(303, result.url);
	},

	portal: async (event) => {
		requireFeature('billing');
		const ctx = await requireOrgContext(event, 'billing:manage');
		const result = await runAction(() =>
			openBillingPortal(useServices(), {
				organizationId: ctx.organization.id,
				organizationSlug: ctx.organization.slug
			})
		);
		if (isFailure(result)) return result;
		redirect(303, result.url);
	}
};
