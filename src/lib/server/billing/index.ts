import type { AppConfig } from '$lib/server/config';
import { NotConfiguredError } from '$lib/server/errors';
import { createStripeProvider } from './stripe';
import type { BillingProvider } from './types';

export * from './types';

const NOT_CONFIGURED =
	'Billing is not configured. Set BILLING_PROVIDER and the provider credentials (see docs/billing.md).';

/** Used when BILLING_PROVIDER=none: the app runs normally and everyone is on the free plan. */
export function createNoBillingProvider(): BillingProvider {
	return {
		name: 'none',
		configured: false,
		async createCheckoutSession() {
			throw new NotConfiguredError(NOT_CONFIGURED);
		},
		async createPortalSession() {
			throw new NotConfiguredError(NOT_CONFIGURED);
		},
		async parseWebhook() {
			throw new NotConfiguredError(NOT_CONFIGURED);
		}
	};
}

export function createBillingProviderFromConfig(config: AppConfig['billing']): BillingProvider {
	if (config.provider === 'stripe' && config.stripe) {
		return createStripeProvider(config.stripe);
	}
	return createNoBillingProvider();
}
