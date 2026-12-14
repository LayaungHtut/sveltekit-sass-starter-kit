import { boolean, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { timestamps, timestamptz } from './columns';
import { organizations } from './organizations';

export const SUBSCRIPTION_STATUSES = [
	'active',
	'trialing',
	'past_due',
	'unpaid',
	'canceled',
	'incomplete',
	'incomplete_expired',
	'paused'
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/**
 * One subscription per organization. No row means the organization is on the default (free)
 * plan. Rows are written only by verified billing-provider webhooks or by the
 * `npm run billing:set-plan` admin script (provider = 'manual').
 */
export const subscriptions = pgTable('subscriptions', {
	organizationId: uuid('organization_id')
		.primaryKey()
		.references(() => organizations.id, { onDelete: 'cascade' }),
	planId: text('plan_id').notNull(),
	status: text('status', { enum: SUBSCRIPTION_STATUSES }).notNull(),
	provider: text('provider').notNull(),
	providerCustomerId: text('provider_customer_id'),
	providerSubscriptionId: text('provider_subscription_id').unique(
		'subscriptions_provider_subscription_unique'
	),
	currentPeriodEnd: timestamptz('current_period_end'),
	cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
	/** Creation time of the newest provider event applied — older, late-delivered events are ignored. */
	lastEventAt: timestamptz('last_event_at'),
	...timestamps
});

/** Processed webhook event IDs — makes webhook handling idempotent across retries. */
export const billingEvents = pgTable('billing_events', {
	id: text('id').primaryKey(),
	provider: text('provider').notNull(),
	type: text('type').notNull(),
	processedAt: timestamptz('processed_at').notNull().defaultNow()
});
