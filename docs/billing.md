# Billing

SaaSForge ships a provider-independent billing layer and a Stripe adapter. The app runs normally without any payment provider: every organization is then on the free plan, and upgrade buttons explain that billing is not configured.

> **What has and has not been verified.** Webhook signature verification, event normalization, idempotency and entitlement logic are covered by automated tests using Stripe's documented formats. The calls that create Checkout and Billing Portal sessions are implemented against Stripe's documented REST API but **cannot be exercised without your Stripe account** — run the test-mode checklist below before taking real payments.

## Concepts

| Concept          | Where                                                                                  | Notes                                                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Plans**        | `src/lib/config/plans.ts`                                                              | Names, descriptions and **limits** (projects, members, API keys). Prices are not in code — they live in your payment provider.  |
| **Subscription** | `subscriptions` table                                                                  | One row per organization, written **only** by verified webhooks or the `billing:set-plan` script. No row → default (free) plan. |
| **Entitlements** | `getOrganizationPlan()`, `assertWithinLimit()` in `src/lib/server/services/billing.ts` | Statuses `active`, `trialing` and `past_due` (grace period) grant the paid plan; anything else falls back to free.              |
| **Provider**     | `BillingProvider` interface, `src/lib/server/billing/`                                 | `none` or `stripe`. Checkout, portal, webhook parsing.                                                                          |
| **Events**       | `billing_events` table                                                                 | Ids of processed webhook events, for idempotency.                                                                               |

The most important rule: **the plan changes when the provider confirms it, not when a user returns from checkout.** The success page says "your plan updates as soon as the payment provider confirms", and nothing is granted until a signed webhook arrives.

## How a subscription flows

```text
Owner clicks "Upgrade to Pro"
  → POST ?/checkout → startCheckout() → Stripe Checkout Session (metadata: organization_id)
  → browser redirected to Stripe → customer pays
  → Stripe sends customer.subscription.created / updated
  → POST /api/webhooks/billing
      verify signature (HMAC-SHA256, 5-minute tolerance)
      normalize → applyBillingEvent() in one transaction:
        record event id (duplicates → "duplicate")
        ignore events older than the last applied one ("stale")
        upsert subscription, audit "billing.subscription_updated"
  → entitlements change on the next request
Owner clicks "Manage billing" → Stripe Billing Portal (cancel, change card, invoices)
```

`checkout.session.completed` is intentionally ignored: the subscription events that follow carry everything needed, including the organization id copied into the subscription's metadata.

## Setting up Stripe (test mode first)

1. In the Stripe Dashboard (test mode), create a **Product** "Pro" with a recurring **Price**. Copy the price id (`price_…`).
2. Create a restricted **API key** with write access to Checkout Sessions, Billing Portal sessions and read access to Customers and Subscriptions — or use the test secret key while developing.
3. Configure the **Customer Portal** (Settings → Billing → Customer portal): allow cancellation and payment method updates.
4. Add a **webhook endpoint** `https://<your APP_URL>/api/webhooks/billing` with these events:
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `customer.subscription.paused`, `customer.subscription.resumed` (optional)
5. Set the environment:

```sh
BILLING_PROVIDER=stripe
STRIPE_SECRET_KEY=sk_test_…
STRIPE_WEBHOOK_SECRET=whsec_…
STRIPE_PRICE_PRO=price_…
```

For local development, forward webhooks with the Stripe CLI and use the secret it prints:

```sh
stripe listen --forward-to localhost:5173/api/webhooks/billing
```

### Test-mode checklist (do this before going live)

- [ ] Upgrade from the billing page; pay with test card `4242 4242 4242 4242`.
- [ ] The webhook is received (Stripe Dashboard → Webhooks shows 200) and the billing page shows **Pro / Active** after a refresh.
- [ ] Plan limits change (e.g. more than 3 active projects allowed).
- [ ] "Manage billing" opens the portal; cancel at period end → the page shows "Ends on …".
- [ ] Test card `4000 0000 0000 0341` (payment fails after attaching) produces `past_due`, which keeps the plan during the grace period.
- [ ] Canceling immediately in the Dashboard drops the organization to Free.
- [ ] Re-sending an event from the Dashboard returns `{"result":"duplicate"}`.
- [ ] The audit log shows `billing.checkout_started` and `billing.subscription_updated`.

Then switch to live keys, a live price and a live webhook endpoint.

## Granting plans without a payment provider

```sh
npm run billing:set-plan -- --org acme --plan pro     # grant
npm run billing:set-plan -- --org acme --plan free    # remove
```

This writes a subscription with `provider = 'manual'` and records it in the organization's audit log. Use it for enterprise contracts, complimentary accounts, or to develop plan-gated features locally. It never contacts a payment provider and never simulates a payment.

## Changing plans and limits

Edit `src/lib/config/plans.ts`. Limits are checked in the services that create limited resources (`createProject`, `createInvitation`, `createApiKey`) while holding the organization lock, so concurrent requests cannot exceed a limit. To limit a new resource, add a key to `PlanLimits` and call `assertWithinLimit()`.

Downgrades never delete data: an organization over its new limit keeps everything but cannot create more until it is back under the limit (for projects, archiving frees a slot).

With `FEATURE_BILLING=false`, the billing page is hidden and **no limits are enforced**.

## Deleting organizations that pay

An organization — or an account whose deletion would delete organizations — cannot be deleted while it has a provider subscription that still renews. Deleting it would remove the only link to the customer's billing portal while the provider keeps charging them. The owner is asked to cancel in _Settings → Billing → Manage billing_ first; once the provider's webhook reports the subscription as canceled or set to end at the period end, deletion works. Manually granted plans never block deletion. The rule is `assertNoRenewingSubscription()` in `src/lib/server/services/billing.ts`.

## Other providers

Implement `BillingProvider` (`src/lib/server/billing/types.ts`) — `createCheckoutSession`, `createPortalSession` and `parseWebhook` returning normalized events — and select it in `createBillingProviderFromConfig()`. Paddle, Lemon Squeezy and similar merchant-of-record providers fit this shape. The rest of the app (entitlements, UI, idempotency) stays the same.

## Taxes, invoices and receipts

Handled by the provider (Stripe Tax, Stripe invoices and the customer portal). SaaSForge does not generate invoices.
