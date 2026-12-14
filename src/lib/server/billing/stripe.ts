import { createHmac } from 'node:crypto';
import type { PlanId } from '$lib/config/plans';
import { safeEqual } from '$lib/server/crypto';
import { SUBSCRIPTION_STATUSES, type SubscriptionStatus } from '$lib/server/db/schema';
import { ProviderError } from '$lib/server/errors';
import {
	WebhookSignatureError,
	type BillingEvent,
	type BillingProvider,
	type NormalizedSubscription
} from './types';

/**
 * Stripe billing provider using the REST API directly (no SDK dependency).
 *
 * Implemented against Stripe's documented API and webhook signing scheme. Signature
 * verification and event normalization are covered by unit tests; checkout and portal calls
 * need real Stripe credentials to verify — see BILLING.md for the test-mode checklist.
 */
export interface StripeOptions {
	secretKey: string;
	webhookSecret: string;
	prices: Record<PlanId, string | undefined>;
	/** Maximum age of a webhook signature in seconds (Stripe's libraries default to 300). */
	toleranceSeconds?: number;
	fetch?: typeof fetch;
	now?: () => number;
}

const API_BASE = 'https://api.stripe.com/v1';
const REQUEST_TIMEOUT_MS = 15_000;

export function createStripeProvider(options: StripeOptions): BillingProvider {
	const fetchImpl = options.fetch ?? fetch;
	const tolerance = options.toleranceSeconds ?? 300;
	const now = options.now ?? Date.now;

	const planForPrice = (priceId: string | undefined): PlanId | null => {
		if (!priceId) return null;
		const entry = Object.entries(options.prices).find(([, price]) => price === priceId);
		return (entry?.[0] as PlanId | undefined) ?? null;
	};

	const post = async (path: string, params: Record<string, string>) => {
		let response: Response;
		try {
			response = await fetchImpl(`${API_BASE}${path}`, {
				method: 'POST',
				headers: {
					Authorization: `Bearer ${options.secretKey}`,
					'Content-Type': 'application/x-www-form-urlencoded'
				},
				body: new URLSearchParams(params),
				signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
			});
		} catch (error) {
			throw new ProviderError(
				'stripe',
				'The billing provider could not be reached. Please try again.',
				error
			);
		}
		const body = (await response.json().catch(() => ({}))) as {
			url?: string;
			error?: { message?: string };
		};
		if (!response.ok || typeof body.url !== 'string') {
			throw new ProviderError(
				'stripe',
				'The billing provider could not start this session. Please try again or contact support.',
				{ status: response.status, message: body.error?.message }
			);
		}
		return { url: body.url };
	};

	return {
		name: 'stripe',
		configured: true,

		async createCheckoutSession(input) {
			const price = options.prices[input.planId];
			if (!price)
				throw new ProviderError(
					'stripe',
					`No Stripe price is configured for the ${input.planId} plan.`
				);
			const params: Record<string, string> = {
				mode: 'subscription',
				'line_items[0][price]': price,
				'line_items[0][quantity]': '1',
				success_url: input.successUrl,
				cancel_url: input.cancelUrl,
				client_reference_id: input.organizationId,
				'metadata[organization_id]': input.organizationId,
				// Copied onto the subscription so every subscription webhook identifies the organization.
				'subscription_data[metadata][organization_id]': input.organizationId
			};
			if (input.customerId) params.customer = input.customerId;
			else params.customer_email = input.customerEmail;
			return post('/checkout/sessions', params);
		},

		createPortalSession(input) {
			return post('/billing_portal/sessions', {
				customer: input.customerId,
				return_url: input.returnUrl
			});
		},

		async parseWebhook(payload, headers) {
			verifyStripeSignature(
				payload,
				headers.get('stripe-signature'),
				options.webhookSecret,
				tolerance,
				now()
			);
			const event = JSON.parse(payload) as StripeEvent;
			const createdAt = new Date((event.created ?? 0) * 1000);

			if (
				event.type === 'customer.subscription.created' ||
				event.type === 'customer.subscription.updated' ||
				event.type === 'customer.subscription.deleted' ||
				event.type === 'customer.subscription.paused' ||
				event.type === 'customer.subscription.resumed'
			) {
				const subscription = normalizeSubscription(
					event.data.object as StripeSubscription,
					planForPrice
				);
				return {
					id: event.id,
					createdAt,
					type:
						event.type === 'customer.subscription.deleted'
							? 'subscription.deleted'
							: 'subscription.updated',
					subscription
				} satisfies BillingEvent;
			}
			return { id: event.id, createdAt, type: 'ignored', providerType: event.type };
		}
	};
}

interface StripeEvent {
	id: string;
	type: string;
	created?: number;
	data: { object: unknown };
}

interface StripeSubscription {
	id: string;
	customer: string | { id: string } | null;
	status: string;
	cancel_at_period_end?: boolean;
	current_period_end?: number;
	metadata?: Record<string, string>;
	items?: { data?: Array<{ price?: { id?: string }; current_period_end?: number }> };
}

export function normalizeSubscription(
	subscription: StripeSubscription,
	planForPrice: (priceId: string | undefined) => PlanId | null
): NormalizedSubscription {
	const item = subscription.items?.data?.[0];
	// Newer Stripe API versions moved current_period_end from the subscription to its items.
	const periodEnd = item?.current_period_end ?? subscription.current_period_end;
	const status = (SUBSCRIPTION_STATUSES as readonly string[]).includes(subscription.status)
		? (subscription.status as SubscriptionStatus)
		: 'incomplete';
	return {
		organizationId: subscription.metadata?.organization_id ?? null,
		providerSubscriptionId: subscription.id,
		providerCustomerId:
			typeof subscription.customer === 'string'
				? subscription.customer
				: (subscription.customer?.id ?? null),
		planId: planForPrice(item?.price?.id),
		status,
		currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
		cancelAtPeriodEnd: subscription.cancel_at_period_end ?? false
	};
}

/**
 * Stripe webhook signature scheme: header `t=<unix>,v1=<hex hmac>[,v1=…]`, where the HMAC-SHA256
 * (keyed with the endpoint secret) covers `${t}.${rawBody}`.
 * https://docs.stripe.com/webhooks#verify-manually
 */
export function verifyStripeSignature(
	payload: string,
	header: string | null,
	secret: string,
	toleranceSeconds: number,
	nowMs: number
): void {
	if (!header) throw new WebhookSignatureError('Missing Stripe-Signature header.');

	let timestamp: number | null = null;
	const signatures: string[] = [];
	for (const part of header.split(',')) {
		const [key, value] = part.split('=', 2).map((s) => s.trim());
		if (key === 't') timestamp = Number(value);
		if (key === 'v1' && value) signatures.push(value);
	}
	if (timestamp === null || !Number.isFinite(timestamp) || signatures.length === 0) {
		throw new WebhookSignatureError('Malformed Stripe-Signature header.');
	}
	if (Math.abs(nowMs / 1000 - timestamp) > toleranceSeconds) {
		throw new WebhookSignatureError('Webhook timestamp is outside the tolerance window.');
	}
	const expected = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
	if (!signatures.some((signature) => safeEqual(signature, expected))) {
		throw new WebhookSignatureError('Webhook signature does not match.');
	}
}

/** Test helper and documentation: produces a valid Stripe-Signature header. */
export function signStripePayload(
	payload: string,
	secret: string,
	timestampSeconds: number
): string {
	const signature = createHmac('sha256', secret)
		.update(`${timestampSeconds}.${payload}`)
		.digest('hex');
	return `t=${timestampSeconds},v1=${signature}`;
}
