# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](VERSIONING.md).

## [1.1.0] — 2026-12-14

### Added

- **TOTP MFA & recovery codes**: RFC 6238 authenticator enrollment, single-use hashed recovery codes, `/login/mfa` sign-in challenge, and Security settings UI (`src/lib/server/auth/totp.ts`, `src/lib/server/services/mfa.ts`).
- **OAuth / social sign-in**: Google and GitHub OAuth 2.0 + PKCE (`S256`) sign-in and verified-email account linking (`/auth/oauth/[provider]`, `src/lib/server/auth/oauth.ts`, `src/lib/server/services/oauth.ts`).
- **S3-compatible storage driver**: zero-dependency AWS SigV4 driver for S3, Cloudflare R2, MinIO, and Backblaze B2 (`STORAGE_PROVIDER=s3`, `src/lib/server/storage/s3.ts`).
- **Background job queue**: PostgreSQL-backed queue using `FOR UPDATE SKIP LOCKED` with exponential-backoff retries (`src/lib/server/jobs/index.ts`, `scripts/worker.ts`, `npm run worker`).
- **Real-time push notifications**: Server-Sent Events stream (`/app/notifications/stream`) and pub/sub hub (`src/lib/server/realtime/index.ts`) wired into the app shell for live unread counts and toast alerts.
- **Internationalization (i18n)**: typed `en`/`es` message catalogue (`src/lib/i18n/index.ts`), `Accept-Language` + cookie locale resolution, SSR `<html lang>`, `/api/locale`, and `LocaleSwitcher`.
- **Legal pages**: prerendered `/terms` and `/privacy` starter templates linked in the marketing footer and included in `/sitemap.xml`.
- Migration `0002_jobs_mfa_oauth` adding `background_jobs`, `user_mfa`, `mfa_recovery_codes`, `oauth_accounts`, and the `mfa_challenge` token purpose.
- `docs/brand.md`: product identity, the SaaSForge–YOUTHs relationship, where the brand appears and how to replace it.
- YOUTHs logo files in `static/brand/` and `OrganizationMark.svelte`.
- `<meta name="theme-color">` for light and dark mode.

### Changed

- SaaSForge is now published as **SaaSForge by YOUTHs**. The copyright holder in `LICENSE` is "YOUTHs (Youth Opportunities United Through Human Skills)"; the license is still MIT.
- `src/lib/config/brand.ts` now defines the product and its owner (`organization`), the full product name, license name, social links and the colors used outside CSS. `brand.twitterHandle` moved to `brand.social.x`. Set `owner` to `null` to remove owner attribution from your product.
- Landing page: new hero copy, an "About YOUTHs" section and FAQ entry, an owner column and attribution line in the footer. Docs pages, error pages, the sign-in layout and email footers show the full product name.
- Transactional emails take their button and link color from `brand.colors.primary`.
- The product mark and favicon use an indigo-to-blue gradient.
- Increased Vitest unit/integration timeouts (`15s` / `60s`) so scrypt and PGlite tests do not flake under heavy parallel CPU load.

### Upgrading

- Run `npm run db:migrate` to apply `0002_jobs_mfa_oauth`.
- If you customized `brand.ts`, merge it by hand: rename `twitterHandle` to `social.x`, and add `fullName`, `license`, `organization`, `colors` and `social` (or set `owner` to `null`).

## [1.0.1] — 2026-09-26

Security and reliability release from a second, independent review (see `SECURITY_AUDIT.md`). **Patch release:** bug and security fixes, one additive migration, documentation and tests. No configuration was removed and `/api/v1` response shapes are unchanged.

### Required actions

- Run `npm run db:migrate` (migration `0001_foreign_key_indexes`). It only creates indexes. On large existing tables, `CREATE INDEX` blocks writes to that table while it runs; for big production tables, create the same indexes first with `CREATE INDEX CONCURRENTLY IF NOT EXISTS …` (same names and columns as in `drizzle/0001_foreign_key_indexes.sql`); the migration uses `IF NOT EXISTS` and then has nothing left to do. Otherwise run it in a quiet period.
- If you relied on `/dev/mailbox` from a built server (`node build`) with `APP_ENV=development`/`test`: that page is now served only by `npm run dev`. Read the JSON files in `MAILBOX_DIR` instead.
- Behind a proxy, make sure `ORIGIN` is set (a new startup warning tells you when it is not).

### Security

- Failed-query errors no longer write bound SQL parameters (password hashes, emails, token hashes) to the logs.
- Password hashing leaves one libuv thread free and sheds load beyond a bounded queue with HTTP 503 instead of queueing without limit; tampered hashes with huge scrypt parameters are refused.
- The dev mailbox and the demo-account list on the sign-in page are only served by `vite dev`, never by a built server.
- `db:seed` (and `npm run setup`) no longer create demo accounts in a non-local database without `--allow-remote`.
- Accepting an invitation by id no longer reveals the address of an invitation meant for someone else.

### Fixed

- Deleting an organization (or an account that deletes one) with a still-renewing provider subscription is refused, so customers are not charged for a deleted workspace.
- `PATCH /api/v1/projects/{id}` checks `version` once for the whole request; a stale request no longer partially applies a status change.
- Editing a project that was archived a moment earlier is rejected inside the update itself.
- Member-management actions respect the `organizations` feature flag.
- Stripe and email provider failures are logged (with the provider's status and message).
- Code blocks in the docs can be focused and scrolled with the keyboard (found by the new accessibility tests).
- Dashboard: "1 pending invitation" instead of "1 pending invitations".

### Added

- Migration `0001_foreign_key_indexes`: indexes on foreign-key columns used by `ON DELETE` actions. Measured on 200k rows: deleting an organization with 25 API keys went from 1.8 s to 11 ms.
- Startup warnings for a missing or mismatched `ORIGIN` and for a built server running with a non-production `APP_ENV`.
- `tests/integration/route-guards.test.ts`: calls every `/app` and onboarding load, action and endpoint as signed-out visitor, outsider and member.
- More tenant-isolation, logging, billing and API tests; automated accessibility E2E tests (axe-core, light and dark mode); `npm run test:e2e:all` runs Chromium, Firefox and WebKit.
- `docs/upgrading.md`: how to merge a new release into a customized project.

### Changed

- `npm run release` produces a byte-for-byte reproducible archive (fixed timestamps, normalized line endings) and no longer includes seller-only documents or AI-assistant configuration. The credential scan covers Stripe, Resend, AWS, GitHub and SaaSForge keys.
- `npm run test:e2e` explicitly runs Chromium only.
- Dev dependency added: `@axe-core/playwright` (MPL-2.0, tests only).

### Database migrations

- `0001_foreign_key_indexes` — additive (indexes only).

## [1.0.0] — 2026-09-26

First release.

### Added

- **Authentication**: registration, sign-in/out, email verification, password reset and change, email change with confirmation, session list and revocation. scrypt hashing with upgradable parameters, hashed sliding sessions, `__Host-` cookies in production, per-IP and per-account rate limits.
- **Organizations**: multi-tenant workspaces under `/app/<slug>`, organization switcher, invitations (hashed tokens, 7-day expiry, resend/revoke, seat limits), owner/admin/member roles with last-owner protection, settings, JSON export and deletion.
- **Authorization**: shared permission map, role-change and removal rules, route guards, tenant-isolation test suite.
- **Projects** example module: CRUD, archive/restore, search, filters, pagination, optimistic concurrency, plan limits enforced under a row lock, history from the audit log.
- **REST API** `/api/v1` (projects, me) with API-key authentication, scopes, strict validation, error envelopes, request ids and rate-limit headers; `/api/health`.
- **API keys**: hashed storage, prefix display, scopes, expiry, revocation, audit and notifications.
- **Audit log** with filters and pagination; personal security log; metadata redaction.
- **Notifications**: in-app notifications, unread counts, per-category in-app/email preferences.
- **Email**: templates, dev mailbox, log, Resend and Postmark transports.
- **Billing**: plans and entitlements, Stripe adapter (Checkout, Portal, signed webhooks), idempotent and order-safe event processing, manual plan grants.
- **Rate limiting** with memory and PostgreSQL stores.
- **UI**: responsive app shell, command palette with live search, onboarding, dashboard computed from real data, dark mode, accessible form, dialog and menu components.
- **Account**: profile and avatar upload (magic-byte validation), personal data export, account deletion with ownership safeguards and audit anonymization.
- **Operations**: validated configuration, `doctor`, `setup`, migrations/seed/reset scripts, cleanup job, Docker Compose PostgreSQL, CSP and security headers, structured logging.
- **Marketing site and docs**: prerendered landing page, `/docs` rendered from `docs/`, sitemap, robots.txt, Open Graph metadata.
- **Tests**: 84 unit, 87 integration (PGlite and PostgreSQL), 18 Playwright end-to-end tests; GitHub Actions CI.
- **Packaging**: `npm run release`, third-party license report, Dockerfile with runtime and tools targets.

### Database migrations

- `0000_initial_schema` — all tables.
