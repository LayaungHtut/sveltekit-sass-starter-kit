# Final commercial readiness — SaaSForge v1.0.1

**Audience:** the seller. **Not shipped to buyers** (excluded by `scripts/release.ts`).
**Date:** 2026-09-26 · **Environment:** Windows 11, Node.js 24.19, npm 12, PostgreSQL 17 (Docker 29.7), PGlite 0.5.8, Playwright 1.60 (Chromium, Firefox).

Everything under **Verified** was run during this review, and the result is stated as observed. Everything that was not run is under **Not verified**, even where the code is believed correct.

---

## Verified

### Automated suites (final regression)

| Check                                                   | Result                                                                                                                                                                                                              |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type-check (`svelte-check --fail-on-warnings`)          | 0 errors, 0 warnings                                                                                                                                                                                                |
| Lint (Prettier + ESLint)                                | Clean                                                                                                                                                                                                               |
| Unit tests (Vitest)                                     | 90/90 passed (was 84 in v1.0.0)                                                                                                                                                                                     |
| Integration tests on PGlite                             | 106/106 passed (was 87)                                                                                                                                                                                             |
| Integration tests on PostgreSQL 17                      | 106/106 passed on PostgreSQL 17 (Docker)                                                                                                                                                                            |
| End-to-end, Chromium, production build                  | 25/25 passed (was 18), including 6 accessibility tests and the dev-mailbox check                                                                                                                                    |
| End-to-end, Firefox                                     | All 25 pass (22 in the full run; the 3 that timed out while PostgreSQL tests and Docker ran in parallel passed when re-run on an idle machine)                                                                      |
| Accessibility (axe-core, WCAG 2.0/2.1/2.2 A + AA rules) | Included in the E2E counts above: 21 pages in light and dark mode, command palette, invite dialog, mobile drawer — 0 violations after one fix                                                                       |
| Production build (`npm run build`)                      | Succeeds (also from the clean buyer extract)                                                                                                                                                                        |
| Docker images (runtime and tools targets)               | Both build; the tools image applied migrations to PostgreSQL; the runtime container reported `healthy`, served CSP and security headers, answered 404 on `/dev/mailbox`, and started with no configuration warnings |
| `npm audit --omit=dev`                                  | 0 vulnerabilities                                                                                                                                                                                                   |
| Release archive reproducibility                         | Identical SHA-256 across two builds, including after touching every source file's timestamp                                                                                                                         |

### Security reproductions (details in `SECURITY_AUDIT.md`)

- **Tokens/secrets in logs:** reproduced that failed queries logged password hashes and emails; fixed; verified by test and again live — during a real PostgreSQL outage the server log showed `params: [REDACTED]` for both failed queries.
- **Password-hashing exhaustion:** reproduced a 1,282 ms file-read stall and an unbounded queue under a 200-request burst; after the fix, 2 ms and 149 requests shed immediately.
- **Dev inbox exposure:** reproduced at the policy level and fixed; the E2E suite proves a built server with `APP_ENV=test` answers 404 on `/dev/mailbox` to a loopback client. The live same-host reverse-proxy reproduction was **not** run (the environment does not allow binding a network-exposed port).
- Invitation email disclosure, API PATCH partial application, paid-organization deletion and remote seeding: reproduced with tests, fixed, regression-tested.

### Tenant isolation

- Service-level suite extended (exports, dashboard, project history, audit filters, notifications, invitations by id).
- New route-level matrix: every load, form action and endpoint under `src/routes/app` and `src/routes/onboarding` (discovered automatically) was called as a signed-out visitor (→ sign-in), a user of another organization (→ 404) and, for 15 admin-only entry points, a plain member (→ 403), with real ids of the target organization. No leak found. A deliberately removed guard was detected (mutation check).

### Live checks on the production build (`node build`, `APP_ENV=production`, PostgreSQL 17) — 21/21 passed

Invalid login (generic message) · invalid registration (field errors) · duplicate email · invalid reset token · expired reset token (page and submission) · signed-out redirect · member on admin page (403) · unknown project (404) · foreign organization (404) · forged session cookie (redirect, `__Host-` cookie cleared) · API without key / invalid key / revoked key (401 envelopes with request id) · malformed JSON (400) · invalid id (404, no internals) · invalid query (400) · failing email provider (neutral response; failure logged without the key) · rate limit (429 with `Retry-After`).

Database outage: `/api/health` → 503; authenticated page → generic 500 page with a request id; API → generic 500 envelope; no stack traces, SQL or connection strings in responses; automatic recovery when the database returned.

### Buyer installation from the archive

A fresh archive was extracted with Windows' built-in `Expand-Archive` into an empty folder, and only the documented commands were used: `npm install` → `npm run setup` → `npm run check` (0 errors) → `npm run lint` (clean) → `npm test` (all passed) → `npm run build` → `npm run dev`, then sign-in page, `/api/health`, auth redirect and the REST API with the seeded key. Confusing points found and fixed in the docs: no instruction to extract the archive and which folder to open; npm's "install scripts blocked" warnings for esbuild (confirmed harmless: the build succeeds without them); cluttered seed output; no upgrade procedure for ZIP deliveries.

### Database

- Upgrade path: a PostgreSQL database created with v1.0.0's migrations and containing data was migrated with v1.0.1's `db:migrate` — exactly one migration applied, all five indexes present, data intact.
- Foreign-key index effect measured: deleting an organization with 25 API keys over 200k audit rows, 1,783 ms → 11 ms.

### Manual inspection

- Visual review of the main pages at 1440 px (light and dark) and 390 px: consistent hierarchy, spacing and states; one copy defect fixed ("1 pending invitations").
- Keyboard: tab order on the app shell (skip link first, logical order, visible focus indicator on every stop); dialog and menu components reviewed for focus management (native `<dialog>`, Popover API with arrow-key navigation).

## Not verified

| Item                                                         | Why / what to do                                                                                                            |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Stripe Checkout and Billing Portal against a Stripe account  | Needs a Stripe (test-mode) account. Run the checklist in `BILLING.md`.                                                      |
| Stripe webhooks delivered by Stripe                          | Signature scheme tested with locally signed payloads only.                                                                  |
| Resend / Postmark delivery                                   | A request with an invalid key reached Resend and was rejected (401) and handled correctly; real delivery never observed.    |
| WebKit (Safari engine)                                       | Playwright's WebKit could not launch on this machine (missing `icudt77.dll`). Run `npm run test:e2e:all` on macOS/Linux/CI. |
| Real Safari, mobile browsers, screen readers                 | Not tested. Automated accessibility checks do not establish WCAG conformance.                                               |
| Same-host reverse-proxy reproduction of the mailbox exposure | Environment restriction (see above). The fix does not depend on request data, so the risk is closed by design.              |
| Hosting platforms (Fly.io, Render, Railway, Kubernetes…)     | Only local `node build` and Docker were run.                                                                                |
| Load and soak testing                                        | Not performed beyond the hashing burst.                                                                                     |
| Independent penetration test                                 | Not performed.                                                                                                              |

## Remaining risks

1. **Billing credibility:** the paid-plan flow has never run against Stripe. If a buyer's first attempt fails, trust in the whole kit suffers.
2. **Missing OAuth** will cost sales among buyers who consider it table stakes.
3. **Single-server assumptions:** local-disk avatars and inline email sending; multi-instance or serverless deployments need a storage driver and ideally a job queue.
4. **Seller identity and support:** no copyright holder, no support or refund policy, no public demo or track record.
5. **MIT license** allows any buyer to publish or resell the kit (see `LICENSE_OPTIONS.md`).
6. **Sign-in under a distributed flood** degrades to fast 503s rather than failing the server; a WAF/CDN rate limit is still advisable.
7. **Maintenance load:** SvelteKit, Svelte, Vite, Drizzle and TypeScript move quickly; buyers will expect updates, and each update must go through the same verification.

## Buyer value

A buyer building a B2B/team SaaS on SvelteKit gets, on day one, the parts that are slow to build and easy to get subtly wrong: organizations with enforced tenant isolation, roles that cannot be escalated, invitations, audit trails, API keys, webhook-driven billing state, email flows, rate limits and production guard rails — with the tests that prove them, a security review that lists its own gaps, and documentation for extending, deploying and upgrading it. It runs locally with no third-party accounts, uses plain PostgreSQL, and has four runtime dependencies, so there is no vendor lock-in and little third-party surface to go stale. The value is saved weeks and reduced risk, not a long feature list.

## Commercial blockers (fix before selling)

These are mostly business tasks; none requires new product features.

1. **Choose the license and fill in the copyright holder** (`LICENSE`, `src/lib/config/brand.ts` `copyrightHolder`; see `LICENSE_OPTIONS.md`).
2. **Run the Stripe test-mode checklist once** (`BILLING.md`) and fix anything it finds. Strongly recommended before charging money for a kit that advertises billing.
3. **Send one real email** through Resend or Postmark (verification and password reset).
4. **Publish a support, update and refund policy** (`COMMERCIALIZATION.md` lists the decisions).
5. **Replace "Price to be announced"** on the landing page, and the "Reporting vulnerabilities" placeholder in `docs/security.md` with a real contact.

Recommended but not blocking: a public read-only demo, and OAuth on the published roadmap only if it has a date you can keep.

## Recommended price range

**This is a recommendation, not a fact.** It is reasoned from the product's scope and from how developer starter kits are commonly positioned; no market data was collected in this review, and competitor prices change — check current listings before deciding.

- Paid SaaS starter kits for more popular frameworks are commonly sold as one-time purchases in roughly the **low-to-mid hundreds of US dollars** for an individual license, with higher team or agency tiers. (General knowledge, not verified here.)
- SaaSForge's scope on multi-tenancy, authorization and testing is at or above what buyers expect at that level; it is **below** expectations on OAuth, admin tooling and verified billing, it has no track record, and the SvelteKit market is smaller.

**Recommendation:**

| License                                            | Launch price (one-time) | After OAuth, verified billing and a public demo |
| -------------------------------------------------- | ----------------------- | ----------------------------------------------- |
| Individual (one developer, unlimited own products) | **US$129–179**          | US$199–249                                      |
| Team / agency (up to ~5 developers, client work)   | **US$299–399**          | US$449–599                                      |

Launching at the lower end with an explicit "v1 — what's included and what isn't" list is more defensible than a premium price that invites comparison on features SaaSForge does not have. Price is the easiest thing to raise after the first reviews.

## v1 release recommendation

**Technically, the implementation is ready for a first commercial release.** The code base passed a second, independent security review whose findings are fixed and regression-tested; tenant isolation is proven at both service and route level; the production build behaves correctly under failure; a buyer can install it from the archive with the documentation alone; and the release process is reproducible and clean.

**Commercially, it is not ready until the blockers above are done** — above all the license decision and a Stripe test-mode run. With those done, sell it as a clearly scoped v1 (email/password authentication, no OAuth or MFA, Node-server deployments) at an early-access price, and publish the "not included" and "not verified" lists as openly as this report does. Do not add features to make it look bigger before launch; the evidence in this review is that its value is reliability.
