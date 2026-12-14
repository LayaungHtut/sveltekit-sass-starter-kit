import type { PlanId } from '$lib/config/plans';
import type { SubscriptionStatus } from '$lib/server/db/schema';

/**
 * Billing provider boundary. The app talks to this interface only; Stripe (or Paddle,
 * Lemon Squeezy, …) lives behind it. Subscription state in the database changes only in
 * response to *verified* webhook events — never because a redirect said "success".
 */
export interface BillingProvider {
	readonly name: string;
	/** False for the `none` provider: checkout and portal are unavailable. */
	readonly configured: boolean;
	createCheckoutSession(input: CheckoutInput): Promise<{ url: string }>;
	createPortalSession(input: { customerId: string; returnUrl: string }): Promise<{ url: string }>;
	/** Verifies the webhook signature and normalizes the event. Throws on invalid signatures. */
	parseWebhook(payload: string, headers: Headers): Promise<BillingEvent>;
}

export interface CheckoutInput {
	organizationId: string;
	planId: PlanId;
	customerEmail: string;
	/** Existing provider customer for this organization, if any. */
	customerId: string | null;
	successUrl: string;
	cancelUrl: string;
}

export interface NormalizedSubscription {
	/** Our organization id, taken from subscription metadata set at checkout. */
	organizationId: string | null;
	providerSubscriptionId: string;
	providerCustomerId: string | null;
	/** `null` when the provider price does not map to a configured plan. */
	planId: PlanId | null;
	status: SubscriptionStatus;
	currentPeriodEnd: Date | null;
	cancelAtPeriodEnd: boolean;
}

export type BillingEvent =
	| {
			id: string;
			createdAt: Date;
			type: 'subscription.updated' | 'subscription.deleted';
			subscription: NormalizedSubscription;
	  }
	| { id: string; createdAt: Date; type: 'ignored'; providerType: string };

export class WebhookSignatureError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'WebhookSignatureError';
	}
}
