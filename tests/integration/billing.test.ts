import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BillingEvent, NormalizedSubscription } from '$lib/server/billing';
import { createStripeProvider, signStripePayload } from '$lib/server/billing/stripe';
import { organizations, subscriptions } from '$lib/server/db/schema';
import { deleteAccount } from '$lib/server/services/account';
import {
	applyBillingEvent,
	getOrganizationPlan,
	setPlanManually
} from '$lib/server/services/billing';
import { deleteOrganization, type OrgContext } from '$lib/server/services/organizations';
import { NO_REQUEST_META } from '$lib/server/services/types';
import {
	createOrgWithOwner,
	createUser,
	setupTestContext,
	TEST_PASSWORD,
	type TestContext
} from './helpers';

const secret = 'whsec_integration';
const stripe = createStripeProvider({
	secretKey: 'sk_test_unused',
	webhookSecret: secret,
	prices: { free: undefined, pro: 'price_pro' }
});

let t: TestContext;
let ctx: OrgContext;

function subscriptionEvent(
	id: string,
	createdAt: Date,
	overrides: Partial<NormalizedSubscription> = {},
	type: 'subscription.updated' | 'subscription.deleted' = 'subscription.updated'
): BillingEvent {
	return {
		id,
		createdAt,
		type,
		subscription: {
			organizationId: ctx.organization.id,
			providerSubscriptionId: 'sub_123',
			providerCustomerId: 'cus_123',
			planId: 'pro',
			status: 'active',
			currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
			cancelAtPeriodEnd: false,
			...overrides
		}
	};
}

beforeAll(async () => {
	t = await setupTestContext({ billing: stripe });
	const owner = await createUser(t.services);
	ctx = await createOrgWithOwner(t.services, owner, 'Billing Org');
});
afterAll(async () => {
	await t.close();
});

describe('plans and entitlements', () => {
	it('uses the free plan without a subscription', async () => {
		const plan = await getOrganizationPlan(t.services, t.services.db, ctx.organization.id);
		expect(plan.plan.id).toBe('free');
		expect(plan.limits.projects).toBe(3);
	});
});

describe('webhook processing', () => {
	it('activates the paid plan from a subscription event', async () => {
		expect(
			await applyBillingEvent(t.services, subscriptionEvent('evt_1', new Date(Date.now() - 60_000)))
		).toBe('applied');
		const plan = await getOrganizationPlan(t.services, t.services.db, ctx.organization.id);
		expect(plan.plan.id).toBe('pro');
		expect(plan.subscription?.providerCustomerId).toBe('cus_123');
	});

	it('is idempotent: a retried event is not applied twice', async () => {
		expect(await applyBillingEvent(t.services, subscriptionEvent('evt_1', new Date()))).toBe(
			'duplicate'
		);
	});

	it('ignores events older than the last applied one (out-of-order delivery)', async () => {
		expect(
			await applyBillingEvent(
				t.services,
				subscriptionEvent('evt_old', new Date(Date.now() - 3_600_000), { status: 'past_due' })
			)
		).toBe('stale');
		const [row] = await t.services.db
			.select()
			.from(subscriptions)
			.where(eq(subscriptions.organizationId, ctx.organization.id));
		expect(row.status).toBe('active');
	});

	it('keeps paid entitlements during past_due (grace) and drops them when canceled', async () => {
		await applyBillingEvent(
			t.services,
			subscriptionEvent('evt_2', new Date(), { status: 'past_due' })
		);
		expect(
			(await getOrganizationPlan(t.services, t.services.db, ctx.organization.id)).plan.id
		).toBe('pro');

		await applyBillingEvent(
			t.services,
			subscriptionEvent('evt_3', new Date(Date.now() + 1000), {}, 'subscription.deleted')
		);
		const plan = await getOrganizationPlan(t.services, t.services.db, ctx.organization.id);
		expect(plan.plan.id).toBe('free');
		expect(plan.subscription?.status).toBe('canceled');
	});

	it('ignores events for unknown organizations', async () => {
		const event = subscriptionEvent('evt_unknown', new Date(), {
			organizationId: '00000000-0000-0000-0000-000000000000',
			providerSubscriptionId: 'sub_other'
		});
		expect(await applyBillingEvent(t.services, event)).toBe('unknown_organization');
	});

	it('processes a signed Stripe payload end to end', async () => {
		const owner = await createUser(t.services);
		const other = await createOrgWithOwner(t.services, owner, 'Stripe E2E');
		const now = Math.floor(Date.now() / 1000);
		const payload = JSON.stringify({
			id: 'evt_signed',
			type: 'customer.subscription.created',
			created: now,
			data: {
				object: {
					id: 'sub_signed',
					customer: 'cus_signed',
					status: 'trialing',
					metadata: { organization_id: other.organization.id },
					items: { data: [{ price: { id: 'price_pro' }, current_period_end: now + 86_400 }] }
				}
			}
		});
		const event = await stripe.parseWebhook(
			payload,
			new Headers({ 'stripe-signature': signStripePayload(payload, secret, now) })
		);
		expect(await applyBillingEvent(t.services, event)).toBe('applied');
		const plan = await getOrganizationPlan(t.services, t.services.db, other.organization.id);
		expect(plan.plan.id).toBe('pro');
		expect(plan.subscription?.status).toBe('trialing');
	});
});

describe('manual plans', () => {
	it('grants and removes plans without a provider', async () => {
		const owner = await createUser(t.services);
		const manual = await createOrgWithOwner(t.services, owner, 'Manual');
		await setPlanManually(t.services.db, manual.organization.id, 'pro');
		expect(
			(await getOrganizationPlan(t.services, t.services.db, manual.organization.id)).subscription
				?.provider
		).toBe('manual');
		await setPlanManually(t.services.db, manual.organization.id, 'free');
		expect(
			(await getOrganizationPlan(t.services, t.services.db, manual.organization.id)).subscription
		).toBeNull();
	});
});

describe('deleting organizations with a paid subscription', () => {
	async function paidOrganization(name: string) {
		const owner = await createUser(t.services);
		const org = await createOrgWithOwner(t.services, owner, name);
		await applyBillingEvent(t.services, {
			...subscriptionEvent(`evt_${name}`, new Date(), {
				organizationId: org.organization.id,
				providerSubscriptionId: `sub_${name}`
			})
		});
		return { owner, org };
	}

	it('refuses to delete an organization whose provider subscription would keep charging', async () => {
		const { org } = await paidOrganization('paying-org');
		await expect(deleteOrganization(t.services, org, NO_REQUEST_META)).rejects.toThrow(
			/Cancel the subscription/
		);
		expect(
			await t.services.db
				.select()
				.from(organizations)
				.where(eq(organizations.id, org.organization.id))
		).toHaveLength(1);
	});

	it('refuses account deletion that would delete such an organization', async () => {
		const { owner } = await paidOrganization('paying-solo');
		await expect(
			deleteAccount(t.services, owner, { password: TEST_PASSWORD }, NO_REQUEST_META)
		).rejects.toThrow(/Cancel the subscription/);
	});

	it('allows deletion once the subscription is canceled or set to end', async () => {
		const { org } = await paidOrganization('canceling-org');
		await applyBillingEvent(
			t.services,
			subscriptionEvent('evt_canceling-org-2', new Date(Date.now() + 1000), {
				organizationId: org.organization.id,
				providerSubscriptionId: 'sub_canceling-org',
				cancelAtPeriodEnd: true
			})
		);
		await expect(deleteOrganization(t.services, org, NO_REQUEST_META)).resolves.toBeUndefined();
	});

	it('does not block manually granted plans', async () => {
		const owner = await createUser(t.services);
		const org = await createOrgWithOwner(t.services, owner, 'Comped');
		await setPlanManually(t.services.db, org.organization.id, 'pro');
		await expect(deleteOrganization(t.services, org, NO_REQUEST_META)).resolves.toBeUndefined();
	});
});
