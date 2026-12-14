import { json } from '@sveltejs/kit';
import { WebhookSignatureError } from '$lib/server/billing';
import { errorDetails } from '$lib/server/logger';
import { useServices } from '$lib/server/runtime';
import { applyBillingEvent } from '$lib/server/services/billing';
import type { RequestHandler } from './$types';

/**
 * Billing provider webhooks (Stripe: point the endpoint at https://<APP_URL>/api/webhooks/billing).
 *
 * The raw body is verified with the provider's signing secret before anything is trusted.
 * Processing is idempotent, so provider retries are safe. Returning a non-2xx status makes the
 * provider retry, which is what we want for transient failures.
 */
export const POST: RequestHandler = async ({ request }) => {
	const s = useServices();
	if (!s.billing.configured) {
		return json(
			{ error: { code: 'NOT_CONFIGURED', message: 'Billing is not configured.' } },
			{ status: 503 }
		);
	}

	const payload = await request.text();
	let event;
	try {
		event = await s.billing.parseWebhook(payload, request.headers);
	} catch (error) {
		if (error instanceof WebhookSignatureError || error instanceof SyntaxError) {
			s.logger.warn('Rejected billing webhook', { reason: (error as Error).message });
			return json(
				{ error: { code: 'INVALID_SIGNATURE', message: 'Invalid webhook signature.' } },
				{ status: 400 }
			);
		}
		throw error;
	}

	try {
		const result = await applyBillingEvent(s, event);
		s.logger.info('Billing webhook processed', { eventId: event.id, type: event.type, result });
		return json({ received: true, result });
	} catch (error) {
		s.logger.error('Billing webhook failed', { eventId: event.id, error: errorDetails(error) });
		return json(
			{ error: { code: 'PROCESSING_FAILED', message: 'Webhook processing failed.' } },
			{ status: 500 }
		);
	}
};
