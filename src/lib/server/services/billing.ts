import { eq, inArray } from 'drizzle-orm';
import {
	DEFAULT_PLAN_ID,
	getPlan,
	isPlanId,
	type Plan,
	type PlanId,
	type PlanLimits
} from '$lib/config/plans';
import type { BillingEvent } from '$lib/server/billing';
import type { Database } from '$lib/server/db';
import {
	billingEvents,
	organizations,
	subscriptions,
	type SubscriptionStatus
} from '$lib/server/db/schema';
import {
	BadRequestError,
	ConflictError,
	NotConfiguredError,
	PlanLimitError
} from '$lib/server/errors';
import { recordAudit } from './audit';
import type { AppServices } from './container';
import { SYSTEM_ACTOR, type Actor, type RequestMeta } from './types';

/**
 * Subscription statuses that grant the paid plan's entitlements. `past_due` is included as a
 * grace period while the provider retries the payment; remove it for stricter enforcement.
 */
export const ENTITLED_STATUSES: readonly SubscriptionStatus[] = ['active', 'trialing', 'past_due'];

export type Subscription = typeof subscriptions.$inferSelect;

export interface OrganizationPlan {
	plan: Plan;
	subscription: Subscription | null;
	/** Limits actually enforced. All `null` (unlimited) when the billing feature is disabled. */
	limits: PlanLimits;
}

const UNLIMITED: PlanLimits = { projects: null, members: null, apiKeys: null };

export async function getOrganizationPlan(
	s: Pick<AppServices, 'config'>,
	db: Database,
	organizationId: string
): Promise<OrganizationPlan> {
	const [subscription] = await db
		.select()
		.from(subscriptions)
		.where(eq(subscriptions.organizationId, organizationId))
		.limit(1);

	const entitled = subscription && ENTITLED_STATUSES.includes(subscription.status);
	const plan = getPlan(entitled ? subscription.planId : DEFAULT_PLAN_ID);
	return {
		plan,
		subscription: subscription ?? null,
		limits: s.config.features.billing ? plan.limits : UNLIMITED
	};
}

export type LimitedResource = keyof PlanLimits;

const RESOURCE_LABELS: Record<LimitedResource, string> = {
	projects: 'active projects',
	members: 'members (including pending invitations)',
	apiKeys: 'active API keys'
};

/**
 * Throws `PlanLimitError` when adding one more `resource` would exceed the plan.
 * Call inside a transaction that holds the organization lock (see `lockOrganization`) so that
 * concurrent requests cannot both pass the check.
 */
export async function assertWithinLimit(
	s: Pick<AppServices, 'config'>,
	db: Database,
	organizationId: string,
	resource: LimitedResource,
	currentCount: number
): Promise<void> {
	const { limits } = await getOrganizationPlan(s, db, organizationId);
	const limit = limits[resource];
	if (limit !== null && currentCount >= limit)
		throw new PlanLimitError(RESOURCE_LABELS[resource], limit);
}

export async function startCheckout(
	s: AppServices,
	input: {
		organizationId: string;
		organizationSlug: string;
		planId: string;
		actor: Actor;
		customerEmail: string;
	},
	meta: RequestMeta
): Promise<{ url: string }> {
	if (!s.billing.configured) {
		throw new NotConfiguredError('Billing is not configured for this installation.');
	}
	if (!isPlanId(input.planId) || !getPlan(input.planId).paid)
		throw new BadRequestError('Unknown plan.');

	const { subscription } = await getOrganizationPlan(s, s.db, input.organizationId);
	const billingPath = `${s.config.appUrl}/app/${input.organizationSlug}/settings/billing`;
	const session = await s.billing.createCheckoutSession({
		organizationId: input.organizationId,
		planId: input.planId,
		customerEmail: input.customerEmail,
		customerId: subscription?.providerCustomerId ?? null,
		successUrl: `${billingPath}?checkout=success`,
		cancelUrl: `${billingPath}?checkout=canceled`
	});
	await recordAudit(s.db, {
		organizationId: input.organizationId,
		actor: input.actor,
		action: 'billing.checkout_started',
		metadata: { planId: input.planId },
		meta
	});
	return session;
}

export async function openBillingPortal(
	s: AppServices,
	input: { organizationId: string; organizationSlug: string }
): Promise<{ url: string }> {
	const { subscription } = await getOrganizationPlan(s, s.db, input.organizationId);
	if (!subscription?.providerCustomerId || subscription.provider !== s.billing.name) {
		throw new BadRequestError(
			'This organization has no subscription managed by the billing provider.'
		);
	}
	return s.billing.createPortalSession({
		customerId: subscription.providerCustomerId,
		returnUrl: `${s.config.appUrl}/app/${input.organizationSlug}/settings/billing`
	});
}

/** Statuses after which the provider no longer charges the customer. */
const ENDED_STATUSES: readonly SubscriptionStatus[] = ['canceled', 'incomplete_expired'];

/**
 * Refuses to delete organizations whose provider-managed subscription would keep renewing.
 * Deleting the organization removes the only link to the provider's customer (and the billing
 * portal), so the customer would go on being charged for a workspace that no longer exists.
 * Subscriptions set to end at the period end, and manually granted plans, do not block.
 */
export async function assertNoRenewingSubscription(
	db: Database,
	organizations: { id: string; name: string }[]
): Promise<void> {
	if (organizations.length === 0) return;
	const rows = await db
		.select({
			organizationId: subscriptions.organizationId,
			status: subscriptions.status,
			provider: subscriptions.provider,
			cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd
		})
		.from(subscriptions)
		.where(
			inArray(
				subscriptions.organizationId,
				organizations.map((organization) => organization.id)
			)
		);
	const renewing = rows.filter(
		(row) =>
			row.provider !== 'manual' && !ENDED_STATUSES.includes(row.status) && !row.cancelAtPeriodEnd
	);
	if (renewing.length === 0) return;
	const names = organizations
		.filter((organization) => renewing.some((row) => row.organizationId === organization.id))
		.map((organization) => organization.name)
		.join(', ');
	throw new ConflictError(
		`${names} has an active paid subscription. Cancel the subscription in Settings → Billing → Manage billing first, so you are not charged again, then delete the organization.`
	);
}

export type ApplyResult = 'applied' | 'duplicate' | 'ignored' | 'stale' | 'unknown_organization';

/**
 * Applies a verified billing event. Idempotent: each provider event id is processed once
 * (retries return 'duplicate'), and events older than the last applied one are skipped
 * ('stale'), so out-of-order delivery cannot roll a subscription back.
 */
export async function applyBillingEvent(
	s: Pick<AppServices, 'db' | 'logger' | 'billing'>,
	event: BillingEvent
): Promise<ApplyResult> {
	return s.db.transaction(async (tx) => {
		const inserted = await tx
			.insert(billingEvents)
			.values({
				id: event.id,
				provider: s.billing.name,
				type: event.type === 'ignored' ? event.providerType : event.type
			})
			.onConflictDoNothing()
			.returning({ id: billingEvents.id });
		if (inserted.length === 0) return 'duplicate';
		if (event.type === 'ignored') return 'ignored';

		const incoming = event.subscription;
		let organizationId = incoming.organizationId;
		if (!organizationId) {
			const [existing] = await tx
				.select({ organizationId: subscriptions.organizationId })
				.from(subscriptions)
				.where(eq(subscriptions.providerSubscriptionId, incoming.providerSubscriptionId))
				.limit(1);
			organizationId = existing?.organizationId ?? null;
		}
		const validId = organizationId && /^[0-9a-f-]{36}$/i.test(organizationId);
		const [organization] = validId
			? await tx
					.select({ id: organizations.id })
					.from(organizations)
					.where(eq(organizations.id, organizationId as string))
					.limit(1)
			: [];
		if (!organization) {
			s.logger.warn('Billing event for unknown organization', { eventId: event.id });
			return 'unknown_organization';
		}

		const [current] = await tx
			.select()
			.from(subscriptions)
			.where(eq(subscriptions.organizationId, organization.id))
			.for('update')
			.limit(1);
		if (current?.lastEventAt && current.lastEventAt > event.createdAt) return 'stale';
		if (
			event.type === 'subscription.deleted' &&
			current?.providerSubscriptionId &&
			current.providerSubscriptionId !== incoming.providerSubscriptionId
		) {
			// A previous subscription ended after a newer one replaced it.
			return 'stale';
		}

		if (!incoming.planId) {
			s.logger.warn('Billing event price does not map to a plan; check STRIPE_PRICE_* variables', {
				eventId: event.id
			});
		}
		const values = {
			organizationId: organization.id,
			planId: incoming.planId ?? current?.planId ?? DEFAULT_PLAN_ID,
			status: event.type === 'subscription.deleted' ? ('canceled' as const) : incoming.status,
			provider: s.billing.name,
			providerCustomerId: incoming.providerCustomerId,
			providerSubscriptionId: incoming.providerSubscriptionId,
			currentPeriodEnd: incoming.currentPeriodEnd,
			cancelAtPeriodEnd: incoming.cancelAtPeriodEnd,
			lastEventAt: event.createdAt
		};
		await tx
			.insert(subscriptions)
			.values(values)
			.onConflictDoUpdate({ target: subscriptions.organizationId, set: values });

		await recordAudit(tx, {
			organizationId: organization.id,
			actor: SYSTEM_ACTOR,
			action: 'billing.subscription_updated',
			resource: { type: 'subscription', id: incoming.providerSubscriptionId },
			metadata: { planId: values.planId, status: values.status, provider: s.billing.name }
		});
		return 'applied';
	});
}

/**
 * Grants a plan without a payment provider (enterprise deals, comps, local development).
 * Used by `npm run billing:set-plan`. Setting the default plan removes the subscription.
 */
export async function setPlanManually(
	db: Database,
	organizationId: string,
	planId: PlanId
): Promise<void> {
	await db.transaction(async (tx) => {
		if (planId === DEFAULT_PLAN_ID) {
			await tx.delete(subscriptions).where(eq(subscriptions.organizationId, organizationId));
		} else {
			const values = {
				organizationId,
				planId,
				status: 'active' as const,
				provider: 'manual',
				providerCustomerId: null,
				providerSubscriptionId: null,
				currentPeriodEnd: null,
				cancelAtPeriodEnd: false,
				lastEventAt: new Date()
			};
			await tx
				.insert(subscriptions)
				.values(values)
				.onConflictDoUpdate({ target: subscriptions.organizationId, set: values });
		}
		await recordAudit(tx, {
			organizationId,
			actor: SYSTEM_ACTOR,
			action: 'billing.plan_set_manually',
			metadata: { planId }
		});
	});
}
