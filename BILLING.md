# Billing — production configuration

This file is the operational checklist for turning on payments. The design (plans, entitlements, webhook processing) is explained in [docs/billing.md](docs/billing.md).

## Status of the billing implementation

| Part                                                                                           | Status                                                                                                                   |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Plans and entitlements (`src/lib/config/plans.ts`, `getOrganizationPlan`, `assertWithinLimit`) | Implemented, covered by integration tests                                                                                |
| Webhook signature verification (Stripe scheme, 5-minute tolerance, secret rotation)            | Implemented, covered by unit tests with Stripe's documented algorithm                                                    |
| Webhook processing (idempotency, out-of-order protection, unknown organizations)               | Implemented, covered by integration tests                                                                                |
| Manual plan grants (`npm run billing:set-plan`)                                                | Implemented, tested                                                                                                      |
| Stripe Checkout Session creation                                                               | Implemented against Stripe's documented REST API. **Not verified against a live or test Stripe account by the authors.** |
| Stripe Billing Portal session creation                                                         | Same as above. **Not verified.**                                                                                         |
| Taxes, invoices, dunning emails                                                                | Delegated to Stripe; not implemented in the app                                                                          |

**The application never marks a payment as successful on its own.** A subscription is created or changed only when a signed webhook from the provider says so. With `BILLING_PROVIDER=none` (the default), no payment UI is active and every organization uses the free plan (or a manually granted plan).

## Production setup (Stripe)

1. **Products and prices** — In the Stripe Dashboard, create one recurring Price for each paid plan in `src/lib/config/plans.ts` (the example has `pro`).
2. **API key** — Create a restricted key with write access to _Checkout Sessions_ and _Customer portal_, and read access to _Customers_ and _Subscriptions_.
3. **Customer portal** — Enable it and choose what customers may do (cancel, update payment method, view invoices).
4. **Webhook endpoint** — `https://<APP_URL>/api/webhooks/billing`, events:
   `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`
   (optionally `customer.subscription.paused`, `customer.subscription.resumed`).
5. **Environment variables**

   ```sh
   BILLING_PROVIDER=stripe
   STRIPE_SECRET_KEY=rk_live_…          # restricted key
   STRIPE_WEBHOOK_SECRET=whsec_…
   STRIPE_PRICE_PRO=price_…             # one per paid plan: STRIPE_PRICE_<PLAN_ID>
   ```

   The app refuses to start if any of these is missing while `BILLING_PROVIDER=stripe`.

6. **Content Security Policy** — `form-action` already allows `https://checkout.stripe.com` and `https://billing.stripe.com` (`vite.config.ts`). Adjust if you use a different provider.

## Test-mode checklist (required before live mode)

Run these with test keys, a test price and `stripe listen --forward-to <your-url>/api/webhooks/billing` (or a test-mode webhook endpoint):

- [ ] Upgrade from _Settings → Billing_; pay with `4242 4242 4242 4242`; you return to the billing page with the "Checkout completed" notice.
- [ ] The webhook delivery shows HTTP 200 in Stripe; after a refresh the page shows **Pro · Active** and the audit log shows `billing.subscription_updated`.
- [ ] Plan limits are raised (e.g. create a fourth active project).
- [ ] _Manage billing_ opens the portal; cancel at period end → the page shows "Ends on …"; the organization keeps Pro until then.
- [ ] Card `4000 0000 0000 0341` (attaches, then fails to charge) leads to `past_due`; entitlements stay during the grace period.
- [ ] Cancel immediately in the Dashboard → the organization falls back to Free.
- [ ] Resend an old event from the Dashboard → response `{"result":"duplicate"}`.
- [ ] A request with a wrong signature is rejected with 400 and logged as "Rejected billing webhook".

Only then switch to live keys, live prices and a live webhook endpoint, and repeat the first two checks with a real card.

## Operations

- **Webhook failures** return non-2xx so Stripe retries. Check logs for "Billing webhook failed" and Stripe's delivery log.
- **Price not mapped** — log message "price does not map to a plan": set `STRIPE_PRICE_<PLAN_ID>` for the price used.
- **Manual grants** — `npm run billing:set-plan -- --org <slug> --plan <plan>`; audited as `billing.plan_set_manually`.
- **Grace period** — `past_due` keeps paid entitlements (`ENTITLED_STATUSES` in `src/lib/server/services/billing.ts`); remove it there for stricter enforcement.
- **Refunds, disputes, tax** — handled in Stripe.
