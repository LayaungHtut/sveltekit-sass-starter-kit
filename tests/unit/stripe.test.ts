import { describe, expect, it, vi } from 'vitest';
import { WebhookSignatureError } from '$lib/server/billing';
import {
	createStripeProvider,
	normalizeSubscription,
	signStripePayload,
	verifyStripeSignature
} from '$lib/server/billing/stripe';
import { ProviderError } from '$lib/server/errors';

const secret = 'whsec_test_secret';
const now = 1_790_000_000;

function provider(fetchImpl?: typeof fetch) {
	return createStripeProvider({
		secretKey: 'sk_test_x',
		webhookSecret: secret,
		prices: { free: undefined, pro: 'price_pro' },
		fetch: fetchImpl,
		now: () => now * 1000
	});
}

describe('Stripe webhook signatures', () => {
	const payload = JSON.stringify({ id: 'evt_1', type: 'ping' });

	it('accepts a valid signature', () => {
		expect(() =>
			verifyStripeSignature(
				payload,
				signStripePayload(payload, secret, now),
				secret,
				300,
				now * 1000
			)
		).not.toThrow();
	});

	it('rejects a signature made with another secret', () => {
		const header = signStripePayload(payload, 'whsec_other', now);
		expect(() => verifyStripeSignature(payload, header, secret, 300, now * 1000)).toThrow(
			WebhookSignatureError
		);
	});

	it('rejects a modified payload', () => {
		const header = signStripePayload(payload, secret, now);
		expect(() =>
			verifyStripeSignature(payload.replace('ping', 'pong'), header, secret, 300, now * 1000)
		).toThrow(WebhookSignatureError);
	});

	it('rejects old signatures (replay protection)', () => {
		const header = signStripePayload(payload, secret, now - 301);
		expect(() => verifyStripeSignature(payload, header, secret, 300, now * 1000)).toThrow(
			/tolerance/
		);
	});

	it('rejects missing or malformed headers', () => {
		expect(() => verifyStripeSignature(payload, null, secret, 300, now * 1000)).toThrow(
			WebhookSignatureError
		);
		expect(() => verifyStripeSignature(payload, 'garbage', secret, 300, now * 1000)).toThrow(
			WebhookSignatureError
		);
	});

	it('accepts any matching v1 signature (secret rotation)', () => {
		const good = signStripePayload(payload, secret, now).split(',')[1];
		const header = `t=${now},v1=deadbeef,${good}`;
		expect(() => verifyStripeSignature(payload, header, secret, 300, now * 1000)).not.toThrow();
	});
});

describe('Stripe event normalization', () => {
	const subscription = {
		id: 'sub_1',
		customer: 'cus_1',
		status: 'active',
		cancel_at_period_end: false,
		metadata: { organization_id: 'org-1' },
		items: { data: [{ price: { id: 'price_pro' }, current_period_end: now + 3600 }] }
	};

	it('maps prices to plans and reads the period end from items (newer API versions)', () => {
		const result = normalizeSubscription(subscription, (price) =>
			price === 'price_pro' ? 'pro' : null
		);
		expect(result).toMatchObject({
			organizationId: 'org-1',
			providerSubscriptionId: 'sub_1',
			providerCustomerId: 'cus_1',
			planId: 'pro',
			status: 'active'
		});
		expect(result.currentPeriodEnd?.getTime()).toBe((now + 3600) * 1000);
	});

	it('falls back to the subscription-level period end (older API versions)', () => {
		const legacy = {
			...subscription,
			current_period_end: now + 60,
			items: { data: [{ price: { id: 'price_pro' } }] }
		};
		expect(normalizeSubscription(legacy, () => 'pro').currentPeriodEnd?.getTime()).toBe(
			(now + 60) * 1000
		);
	});

	it('parses verified subscription webhooks and ignores other events', async () => {
		const stripe = provider();
		const updated = JSON.stringify({
			id: 'evt_2',
			type: 'customer.subscription.updated',
			created: now,
			data: { object: subscription }
		});
		const event = await stripe.parseWebhook(
			updated,
			new Headers({ 'stripe-signature': signStripePayload(updated, secret, now) })
		);
		expect(event.type).toBe('subscription.updated');

		const other = JSON.stringify({
			id: 'evt_3',
			type: 'invoice.paid',
			created: now,
			data: { object: {} }
		});
		const ignored = await stripe.parseWebhook(
			other,
			new Headers({ 'stripe-signature': signStripePayload(other, secret, now) })
		);
		expect(ignored).toMatchObject({ type: 'ignored', providerType: 'invoice.paid' });
	});
});

describe('Stripe API calls', () => {
	it('creates a subscription checkout session tied to the organization', async () => {
		const fetchMock = vi.fn(
			async () =>
				new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/1' }), { status: 200 })
		);
		const session = await provider(fetchMock as unknown as typeof fetch).createCheckoutSession({
			organizationId: 'org-1',
			planId: 'pro',
			customerEmail: 'owner@example.com',
			customerId: null,
			successUrl: 'https://app.example.com/ok',
			cancelUrl: 'https://app.example.com/cancel'
		});
		expect(session.url).toBe('https://checkout.stripe.com/c/1');

		const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe('https://api.stripe.com/v1/checkout/sessions');
		expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk_test_x');
		const body = new URLSearchParams(init.body as URLSearchParams);
		expect(body.get('mode')).toBe('subscription');
		expect(body.get('line_items[0][price]')).toBe('price_pro');
		expect(body.get('subscription_data[metadata][organization_id]')).toBe('org-1');
		expect(body.get('customer_email')).toBe('owner@example.com');
	});

	it('turns provider errors into ProviderError without leaking details to users', async () => {
		const fetchMock = vi.fn(
			async () =>
				new Response(JSON.stringify({ error: { message: 'No such price' } }), { status: 400 })
		);
		await expect(
			provider(fetchMock as unknown as typeof fetch).createPortalSession({
				customerId: 'cus_1',
				returnUrl: 'https://x'
			})
		).rejects.toBeInstanceOf(ProviderError);
	});
});
