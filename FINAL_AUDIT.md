# Final audit — SaaSForge v1.0.0

> **Historical record (v1.0.0).** Superseded by `FINAL_COMMERCIAL_READINESS.md` (v1.0.1). Two conclusions below were revised by the second review: the scrypt concurrency cap and the loopback-only dev mailbox (see `SECURITY_AUDIT.md`, v1.0.1 findings 2 and 3). Test counts below are those of v1.0.0. Seller-only; not included in the buyer archive.

**Date:** 2026-09-26. This document states what was built, what was tested and how, what was verified by hand, and what could not be verified. Nothing here is marked complete unless it was implemented and exercised.

**Environment used for verification:** Windows 11, Node.js 24.19, npm 12, Chromium (Playwright 1.60), PGlite 0.5.8, PostgreSQL 17 (Docker), Docker Desktop 29.

---

## 1. Implemented

| Area                      | Implemented                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication            | Registration, sign-in, sign-out (POST), email verification (POST confirm), resend verification, forgot/reset password, password change with session rotation, email change with confirmation and notice to the old address, session list, revoke one / all other sessions. scrypt hashing (OWASP parameters, rehash on upgrade, capped concurrency), SHA-256-hashed sliding sessions, `__Host-` cookies in production, per-IP and per-account rate limits, timing-equalized failures, single-use hashed email tokens. |
| Users                     | Profile (name), avatar upload/removal (1 MB, magic-byte type detection, local storage driver), account settings, security settings, notification preferences, personal security log, JSON data export, account deletion with ownership safeguards and audit anonymization.                                                                                                                                                                                                                                            |
| Organizations             | Create, rename, change URL, delete (typed confirmation), switcher, `/app` → last used organization, invitations (hashed tokens, 7-day expiry, resend, revoke, seat limits, in-app invitations for verified emails, accept via link or in-app, decline), roles owner/admin/member, role changes and removal with last-owner protection under a row lock, leave organization, JSON export. Feature flag for single-workspace mode.                                                                                      |
| Authorization             | Permission map shared by server and UI; `requireUser`, `requireOrgContext(permission)`, `requireFeature` in every load, action and endpoint; 404 for non-members; strict API schemas.                                                                                                                                                                                                                                                                                                                                 |
| Dashboard                 | Real counts (active/archived projects, members, pending invitations, active API keys), plan and usage, recently updated projects, recent activity (admins), getting-started checklist computed from data.                                                                                                                                                                                                                                                                                                             |
| Projects (example module) | Create, view, edit (optimistic concurrency), archive/restore (plan limit on restore), delete (admins, confirmed), search (escaped ILIKE), status filters, sort, pagination, history from the audit log, creator notifications.                                                                                                                                                                                                                                                                                        |
| REST API                  | `/api/v1` (discovery, `me`, projects CRUD + archive/restore via PATCH), bearer API keys, scopes, strict Zod validation, consistent error envelope with request ids, per-key rate limiting with standard headers, per-IP limit on failed auth, 415/400/413/422/409/404 handling, `/api/health`.                                                                                                                                                                                                                        |
| API keys                  | Create (name, scopes, expiry), shown once, SHA-256 at rest, display prefix, revoke, last-used tracking, audit entries, notifications to other admins, plan limit.                                                                                                                                                                                                                                                                                                                                                     |
| Rate limiting             | Provider-independent limiter; memory store (bounded) and PostgreSQL store (atomic upsert); hashed identifiers; cleanup job.                                                                                                                                                                                                                                                                                                                                                                                           |
| Audit logging             | Catalogue of actions, entries written in the same transaction as changes, metadata redaction, organization viewer with action/actor/date filters and pagination, personal security log, project history.                                                                                                                                                                                                                                                                                                              |
| Notifications             | In-app notifications, unread badge, list with unread filter, mark one/all read, open-and-mark-read, per-category in-app/email preferences, emails only to verified addresses, retention cleanup.                                                                                                                                                                                                                                                                                                                      |
| Email                     | Service + HTML/text templates (verification, reset, email change, invitation, notification); transports: dev mailbox (with `/dev/mailbox` viewer, loopback-only outside `vite dev`), log, Resend, Postmark.                                                                                                                                                                                                                                                                                                           |
| Billing                   | Plans/entitlements config, subscriptions table, `BillingProvider` interface, `none` and Stripe providers (Checkout, Billing Portal, webhook signature verification), idempotent and order-safe webhook processing, billing page with usage bars, manual plan grants script.                                                                                                                                                                                                                                           |
| Feature flags             | `organizations`, `apiKeys`, `billing`, `notifications` via environment variables, guarded on the server and reflected in the UI.                                                                                                                                                                                                                                                                                                                                                                                      |
| Configuration             | Zod-validated environment with actionable errors and production safety rules; `npm run doctor`; `npm run setup`.                                                                                                                                                                                                                                                                                                                                                                                                      |
| Database                  | Drizzle schema (14 tables, FKs with explicit delete behavior, indexes, unique and check constraints), generated SQL migration, PGlite/PostgreSQL driver switch, PGlite single-process lock, migrate/seed/reset/studio scripts, Docker Compose PostgreSQL, maintenance cleanup.                                                                                                                                                                                                                                        |
| Error handling            | Typed `AppError`s mapped to form failures, API envelopes and error pages; generic messages with request ids for unexpected errors; structured JSON logs with redaction (including tokens in URLs).                                                                                                                                                                                                                                                                                                                    |
| Security                  | CSP (nonce/hash, theme script hash computed at build), security headers, CSRF via origin checks, open-redirect protection, upload hardening. See `SECURITY_AUDIT.md`.                                                                                                                                                                                                                                                                                                                                                 |
| UI/UX                     | App shell with desktop sidebar and mobile drawer, org switcher, user menu, breadcrumbs, command palette (Ctrl/⌘ + K, live DB search), onboarding (workspace → profile → first project, skippable), toasts and flash messages, empty/loading/error/permission/404 states, light/dark/system themes, accessible dialogs/menus/forms.                                                                                                                                                                                    |
| Marketing & docs          | Prerendered landing page (honest copy, real screenshots, pricing placeholder, FAQ), `/docs` generated from `docs/*.md`, Open Graph/Twitter metadata, canonical URLs, sitemap, robots.txt.                                                                                                                                                                                                                                                                                                                             |
| Tooling & packaging       | GitHub Actions CI, `npm run verify`, `npm run screenshots`, `npm run licenses`, `npm run release` (clean ZIP + checksum + file list), Dockerfile (runtime and tools targets).                                                                                                                                                                                                                                                                                                                                         |

## 2. Tested (automated)

| Suite                                              | Count | Result      | Covers                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------- | ----- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit (`tests/unit`)                                | 84    | ✅ all pass | Validation schemas and password policy, permission map and role rules, scrypt hashing and concurrency cap, tokens, rate limiter, Stripe signature verification and event normalization, Stripe request formation, email templates escaping, mailbox transport, Resend/Postmark request formation and failure handling, configuration rules, redaction, safe redirects, pagination, storage key validation and file sniffing |
| Integration on PGlite (`tests/integration`)        | 87    | ✅ all pass | Auth flows and sessions, tenant isolation (12 tests incl. API), organizations, roles and concurrency, invitations, projects, plan limits and concurrency, API handlers end to end, billing webhooks and entitlements, account deletion and exports, notifications, PostgreSQL rate-limit store                                                                                                                              |
| Integration on PostgreSQL 17 (`TEST_DATABASE_URL`) | 87    | ✅ all pass | Same suite against a real server (throwaway database per file)                                                                                                                                                                                                                                                                                                                                                              |
| End-to-end (Playwright, production build)          | 18    | ✅ all pass | Registration + onboarding, email verification via mailbox, wrong-credential error, server-side validation, protected-route redirect, password reset via mailbox, organization creation and switching, invitations, role change, project lifecycle, search/filter/pagination, 404, member permission denials (UI and crafted request), non-member 404, CSRF rejection, API key create/use/revoke, command palette            |

Also run and passing: `npm run check` (svelte-check, 0 errors, 0 warnings with `--fail-on-warnings`), `npm run lint` (Prettier + ESLint, 0 problems), `npm run build`.

**Mutation check:** removing the organization row lock makes the concurrent plan-limit test fail on PostgreSQL, confirming that test guards a real race. The concurrent owner-demotion test did not fail without the lock in that run (timing), so it is a weaker guard.

## 3. Verified locally (manually or with one-off scripts)

- `npm install && npm run setup && npm run dev` from a clean state; seeded accounts sign in; dev mailbox shows emails.
- **Release archive as a buyer:** extracted `release/saasforge-v1.0.0.zip` into an empty folder, checksum matched, `npm ci`, `npm run setup`, `npm run check` (0 errors), `npm test` (171 pass), dev server served `/api/health`, `/login` and redirected `/app/acme` to sign-in.
- **Production build** (`node build`, `APP_ENV=production`) against PostgreSQL 17: `__Host-session; Secure; HttpOnly; SameSite=Lax` cookie, CSP and security headers, `private, no-store` on signed-in pages, cross-origin form POST rejected (403), API with seeded key, `/dev/mailbox` 404, failing email provider handled with a generic response and a logged `ProviderError`.
- **Docker:** runtime and tools images build; tools image applies migrations; runtime container serves the app against PostgreSQL and reports `healthy`.
- **REST API** manually: 401 missing/invalid key, strict query and body validation, mass-assignment rejection, malformed JSON, wrong content type, 409 stale version, archived read-only, 204 delete, 404 for invalid and deleted ids, rate-limit headers.
- **Accessibility:** axe-core 4.10 (WCAG 2.0/2.1 A & AA + best practices) on 17 pages in light and dark mode, the command palette, invitation and API-key dialogs and the mobile drawer — **0 violations** after fixing 4 findings (missing `<main>` landmark on marketing pages, unlabeled file input, one color-only link). Keyboard: command palette, menus and dialogs operated by keyboard in E2E tests. Screen-reader testing with real assistive technology was **not** performed.
- **Responsive:** screenshots at 375 px, 390 px and 1440 px; no horizontal overflow at 375 px on 19 pages after fixing two overflow bugs; member rows re-flow on narrow screens.
- **Performance:** all client JavaScript for every route together is 338 KB raw / 144 KB gzip (a typical page loads ~35–45 KB gzip), CSS 11 KB gzip; no web fonts; 4 runtime dependencies. Queries are batched (`Promise.all`, joins, bulk inserts); no N+1 patterns found in the request paths reviewed. No load testing was performed.
- **Screenshots and Open Graph image** captured from the running app (`static/screenshots/`, `static/og-image.png`).

## 4. Requires external credentials (not verified)

| Item                                                | Status                                                                                                                                                                                                 |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stripe Checkout Session and Billing Portal creation | Implemented against Stripe's documented REST API; request format unit-tested with a stubbed `fetch`. **Never executed against a Stripe account.** Follow the test-mode checklist in `BILLING.md`.      |
| Stripe webhooks from Stripe's servers               | Signature verification uses Stripe's documented scheme and is tested with locally signed payloads; real deliveries **not** tested.                                                                     |
| Resend delivery                                     | Request format unit-tested. In the production check, a request with a fake key reached Resend's API and was rejected with HTTP 401, which the app handled correctly. **Actual delivery not verified.** |
| Postmark delivery                                   | Request format unit-tested; **never sent to Postmark.**                                                                                                                                                |
| Hosting platforms (Fly.io, Render, Vercel, …)       | **Not tested.** Only `node build` and the Docker images were run locally.                                                                                                                              |

## 5. Known limitations

- No OAuth/social sign-in, no multi-factor authentication, no breach-password check.
- No S3/object-storage driver: avatars use local disk (not suitable for multi-instance or serverless hosting without implementing `StorageProvider`).
- Emails are sent inline in requests (no queue/retries); notifications refresh by polling (no real-time push).
- No internationalization; English copy only.
- No terms of service, privacy policy or cookie notice.
- Registration reveals whether an email is already registered (rate limited, documented).
- Prerendered pages are served without hook-set headers under adapter-node (CSP via meta tag).
- PGlite is single-process: stop the dev server before running database scripts, or use PostgreSQL.
- Automated browser tests run in Chromium only; Firefox and Safari were not tested.
- Search uses `ILIKE`; large datasets need a trigram or full-text index.
- The organization export caps the audit log at 10,000 entries.
- On this development machine, IPv6 loopback did not accept connections, so dev/preview servers bind to `127.0.0.1` by default (documented in troubleshooting).
- `npm audit` reports a moderate esbuild advisory in `drizzle-kit`'s dev-only dependency chain (not reachable at runtime; see `SECURITY_AUDIT.md`).

## 6. Security considerations

See `SECURITY_AUDIT.md` for the full review, the six issues fixed during it, and residual risks. Most important for anyone deploying this:

1. Take organization ids only from `requireOrgContext()` or the API key, and add every new tenant-owned resource to `tests/integration/tenant-isolation.test.ts`.
2. Configure `ORIGIN`, `ADDRESS_HEADER`/`XFF_DEPTH` and `RATE_LIMIT_STORE=postgres` correctly behind proxies.
3. Verify email and Stripe integrations with real credentials before launch.
4. Consider MFA and an independent penetration test before handling sensitive data.

## 7. Commercial readiness

**Ready:**

- Source, documentation (README, 19 guides, billing/security/versioning/commercialization notes), MIT license text, changelog, third-party license report.
- Reproducible release archive (`npm run release`) verified by a clean-room install.
- CI workflow runnable without paid services or secrets.
- Honest marketing site with real screenshots and a pricing placeholder.

**Decisions needed before selling** (not engineering tasks):

- Copyright holder name in `LICENSE` (currently `[COPYRIGHT HOLDER]`) and `brand.copyrightHolder`.
- Price and license model (MIT allows buyers to redistribute the kit; choose a different license with legal advice if that is not intended).
- Support policy and refund policy (`COMMERCIALIZATION.md`).
- Where the product is hosted/sold (no publishing was done).

## 8. Recommended next improvements

1. **OAuth sign-in** (GitHub/Google) — the most requested addition for SaaS starters; the integration point is documented.
2. **TOTP multi-factor authentication** for account security.
3. **Object-storage driver** (S3-compatible) so uploads work on multi-instance and serverless hosting.
4. **Background job table + worker** for emails and webhooks with retries.
5. **Cross-browser E2E** (Firefox, WebKit) in CI.
6. **Audit log CSV export and retention settings** per organization.
7. **Breach-password check** (k-anonymity range API) at registration and password change.
