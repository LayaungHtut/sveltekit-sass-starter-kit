# Commercial gap analysis

**Audience:** the seller. **Not shipped to buyers** (excluded by `scripts/release.ts`).
**Date:** 2026-09-26 · **Basis:** the source tree, tests and documentation as inspected in this review — not earlier claims. No market survey was performed; statements about "free starters" describe what is commonly found in open-source SvelteKit starters and should be checked against the specific alternatives a buyer is likely to compare with.

---

## The honest question

> Why would a developer pay for SaaSForge instead of using a free SvelteKit starter on GitHub?

Because the expensive part of a multi-tenant SaaS is not the sign-in form — it is the rules around it, and those are what free starters most often leave out or leave untested. SaaSForge's value is **correctness work a developer would otherwise do themselves**: tenant isolation that is enforced on every entry point and proven by tests, role rules that survive concurrent requests, audit entries written in the same transaction as the change, billing state that only a signed webhook can change, and deployment guard rails. A buyer pays to skip two to six weeks of that work _and_ the risk of getting it subtly wrong.

That answer only holds for a specific buyer: someone building a **B2B / team-based** product on SvelteKit who wants to own the whole stack (no Supabase/Firebase/Clerk dependency). For a solo consumer app that just needs "Sign in with Google" and a Stripe checkout, a free starter is a reasonable choice and SaaSForge is not obviously better — it currently lacks OAuth.

## Existing strengths (verified in the code)

| Strength                                    | Evidence                                                                                                                                                                                                                                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Multi-tenancy that is actually enforced     | Organization id always comes from `requireOrgContext()` or the API key; foreign ids behave like missing ones (404). Service-level isolation suite **plus** a route-level matrix that calls every `/app` load, action and endpoint as outsider / signed-out / member (added in this review). |
| Authorization rules with concurrency safety | Permission map shared by UI and server; role changes, removals, plan limits and invitations run under an organization row lock; last-owner protection.                                                                                                                                      |
| Security depth beyond the usual             | Hashed sessions, email tokens and API keys; scrypt with bounded load; CSP with hashed inline script; CSRF origin check; rate limits with a shared PostgreSQL store; redacted structured logs; audit log in the same transaction; documented self-audit.                                     |
| Zero-account local development              | PGlite (real PostgreSQL in WASM) + file mailbox: `npm install && npm run setup && npm run dev` works offline. Verified again from a clean archive in this review.                                                                                                                           |
| No vendor lock-in                           | Plain PostgreSQL, adapter-node, providers behind small interfaces (email, billing, storage, rate limiting); four runtime dependencies; Stripe/Resend/Postmark over plain HTTP.                                                                                                              |
| Test suite as a product feature             | ~200 unit/integration tests against real PostgreSQL (PGlite and a PostgreSQL server), Playwright E2E against the production build, automated accessibility checks.                                                                                                                          |
| Documentation                               | 21 guides served in-app, including a feature walkthrough (Projects → your module), deployment, security, and now upgrading.                                                                                                                                                                 |
| API infrastructure                          | `/api/v1` with scoped, expiring, hashed API keys, strict validation, consistent error envelope, rate-limit headers.                                                                                                                                                                         |

## Weaknesses that could prevent a purchase

Ranked by how likely each is to stop a sale.

1. **No OAuth / social sign-in.** For many buyers "Sign in with Google/GitHub" is table stakes in a paid starter. Its absence is the single most likely objection. (Evaluated below — deferred, not implemented in this pass.)
2. **Billing never exercised against Stripe.** Checkout and portal calls are implemented from Stripe's documentation and unit-tested with a stubbed `fetch`, but have never run against a Stripe account. A paid kit whose billing is unverified is a credibility problem. This can be fixed by the seller in about an hour with a free Stripe test account (checklist in `BILLING.md`).
3. **No track record, no public demo, no reviews.** A new product from an unknown seller, sold as a ZIP. Buyers cannot try it before paying. A hosted read-only demo and a public docs site would reduce this more than any feature.
4. **No operator/admin console.** The SaaS owner has no internal UI to look up users, see organizations, or grant plans — only SQL and `npm run billing:set-plan`. Many buyers expect at least a read-only admin area.
5. **No MFA.** Acceptable for many early products, but security-conscious B2B buyers will ask.
6. **Local-disk uploads and inline email sending.** Avatars are stored on disk and emails are sent during the request with no retry queue. Fine on one Node server; not on serverless or multi-instance hosting without writing a storage driver. This narrows deployment targets (no Vercel/Netlify-style serverless out of the box).
7. **Only one example module.** Projects demonstrates the patterns well, but the product has no "real" domain feature; buyers comparing screenshots may perceive it as small.
8. **License and seller identity undecided.** `LICENSE` still says `[COPYRIGHT HOLDER]`, MIT permits redistribution of the kit itself, and there is no support or refund policy. These are business blockers, not engineering ones.
9. **Email providers unverified.** Resend/Postmark request formats are unit-tested; delivery was never observed.
10. **No legal pages or i18n.** Expected by some buyers; reasonable to leave out, but must be stated (it is, in the README).

## Missing expectations (what buyers commonly look for)

| Expectation                         | Status                                           |
| ----------------------------------- | ------------------------------------------------ |
| Email + password auth, verification | ✅                                               |
| OAuth (Google, GitHub)              | ❌ integration point documented only             |
| Teams/organizations, invites, roles | ✅ strong                                        |
| Stripe subscriptions + portal       | ⚠️ implemented, not verified against Stripe      |
| Admin dashboard for the operator    | ❌                                               |
| Landing page, pricing section       | ✅ (pricing placeholder)                         |
| Blog / CMS                          | ❌ (not recommended)                             |
| Deploy guides for specific hosts    | ⚠️ generic Node + Docker; no platform was tested |
| Live demo                           | ❌                                               |

## Unnecessary features

Very little is bloat. The code base is disciplined; no feature exists only to lengthen the feature list. Two items add maintenance cost relative to their buyer value and should not be expanded further:

- **In-app docs site** (`/docs` rendering the Markdown). Nice for demos; duplicates what a buyer reads in their editor.
- **Per-category notification preferences.** More granular than most early SaaS products need. Keep, but do not grow.

## Confusing features

- **PGlite's single-process lock** — running `db:seed`/`db:studio` while `npm run dev` runs fails (with a clear message). Buyers new to PGlite may still be surprised.
- **`APP_ENV` vs `NODE_ENV`** and "development defaults on a built server". Mitigated in this review with a startup warning and by making dev conveniences `vite dev`-only.
- **Two billing documents** (`BILLING.md` operational checklist and `docs/billing.md` design). Both are useful; the split is not obvious.
- **"Organizations" feature flag off** (personal workspace mode) behaves quite differently; it is documented but rarely needed.
- **Manual plans vs provider plans** — `billing:set-plan` is powerful and not visible in the UI.

## Buyer objections and honest answers

| Objection                                 | Answer                                                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| "No Google sign-in?"                      | Correct, not included. The auth design has a documented integration point. (Roadmap item — only promise it with a date you can keep.) |
| "Has the Stripe integration been tested?" | Today: only against Stripe's documented API with stubs. Fix before selling (see blockers).                                            |
| "Can I deploy to Vercel?"                 | Not without an adapter change and a storage driver; it targets Node servers and Docker.                                               |
| "Why not Supabase / Clerk?"               | That is the point: no third-party auth or database vendor; you own the data and the code.                                             |
| "Will you maintain it?"                   | Needs a published support and update policy (currently undecided).                                                                    |
| "Can I see it first?"                     | Needs a public demo.                                                                                                                  |
| "Is it secure?"                           | Self-reviewed with tests and a published audit, not independently pen-tested. Say exactly that.                                       |

## Recommended improvements (in order)

1. **Run the Stripe test-mode checklist** in `BILLING.md` with a free test account; record the result. (Seller task, ~1 hour.)
2. **Send real email** through Resend or Postmark once; record the result. (Seller task.)
3. **Decide the license, copyright holder, support and refund policy** (`LICENSE_OPTIONS.md`).
4. **Publish a live demo** with the seed data (reset nightly) and the docs site.
5. **v1.1: OAuth (GitHub + Google)** implemented behind the existing session model, with account linking rules and tests.
6. **v1.1/1.2: read-only operator console** (users, organizations, subscriptions) guarded by an environment-configured allow-list.
7. **Later: TOTP MFA; S3-compatible storage driver; a small job table for email retries.**

## Features that should NOT be added

- A second database or ORM option, or a "bring your own auth provider" abstraction layer — multiplies the test matrix for little value.
- AI/LLM features, chat widgets, or "AI-ready" marketing — unrelated to the core promise.
- A CMS/blog engine, multiple landing-page themes, or UI component-library sprawl.
- Real-time/WebSocket infrastructure, microservices, GraphQL.
- Internationalization of the kit itself in v1 (buyers who need it will choose their own library).
- Anything that cannot be verified locally or with a free test account before release.

## Should we add features? (Phase 14 evaluation)

Scores are judgments from the code and the buyer analysis above, not measured data.

| Feature                           | Buyer value | Implementation complexity                      | Maintenance cost                            | Security impact                                                 | In v1?                            | Recommendation                                                                                                             |
| --------------------------------- | ----------- | ---------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| OAuth (GitHub, Google)            | High        | Medium (flows, account linking, tests)         | Medium (provider changes)                   | High — account-linking and email-trust mistakes cause takeovers | No                                | **Defer to v1.1.** Needs real provider apps to verify end to end; shipping unverified auth code would add risk, not value. |
| 2FA (TOTP)                        | Medium      | Medium (enrolment, recovery codes, login step) | Low                                         | Positive if done right; lock-out risk                           | No                                | Defer to v1.2.                                                                                                             |
| Background jobs                   | Medium      | Medium (job table, worker, retries)            | Medium                                      | Neutral                                                         | No                                | Defer; a minimal outbox for emails is the first use case.                                                                  |
| File storage (S3-compatible)      | Medium      | Low–medium (one `StorageProvider`)             | Low                                         | Signed URLs / access control needed for private files           | No                                | Defer to v1.1; unlocks multi-instance hosting.                                                                             |
| Internationalization              | Low–medium  | High (every string)                            | High                                        | Neutral                                                         | No                                | Do not add to the kit; document how to add a library.                                                                      |
| Advanced analytics                | Low         | Medium                                         | Medium                                      | Privacy/consent implications                                    | No                                | Do not add.                                                                                                                |
| More example modules              | Medium      | Low each                                       | Medium (each must be tested and maintained) | Neutral                                                         | No                                | At most one more, only if it demonstrates a new pattern (e.g. file attachments).                                           |
| Webhook infrastructure (outgoing) | Medium      | Medium–high (signing, retries, delivery log)   | Medium                                      | SSRF and secret-handling risks                                  | No                                | Defer; pairs with background jobs.                                                                                         |
| Team invitation improvements      | Low         | Low                                            | Low                                         | Neutral                                                         | Already strong                    | No action.                                                                                                                 |
| Advanced RBAC (custom roles)      | Low–medium  | High                                           | High                                        | High — permission bugs are tenant breaches                      | No                                | Do not add; the permission map is easy to extend by hand.                                                                  |
| Billing portal                    | —           | —                                              | —                                           | —                                                               | Implemented (unverified)          | Verify with Stripe test mode.                                                                                              |
| Subscription management           | —           | —                                              | —                                           | —                                                               | Implemented via portal + webhooks | Verify; the guard against deleting a paying organization was added in this review.                                         |

**Conclusion:** no new feature was implemented in this pass. The evidence says the product's value is in reliability, and the highest-value missing feature (OAuth) cannot be verified end to end here. The work went into fixing real defects, strengthening tests and packaging.
