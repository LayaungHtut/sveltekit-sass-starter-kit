# SaaSForge — Implementation Plan

This is the working plan used to build SaaSForge from the `sv create` scaffold. It records the
decisions made up front so later phases (and buyers reading the history) understand _why_ the
codebase looks the way it does.

## 0. Starting point (inspected 2026-09-26)

| Item            | Found                                                                        |
| --------------- | ---------------------------------------------------------------------------- |
| SvelteKit       | 2.63 (config passed to the `sveltekit()` Vite plugin, no `svelte.config.js`) |
| Svelte          | 5.56 (runes forced on for project files)                                     |
| TypeScript      | 6.0, `strict: true`                                                          |
| Tooling         | Vite 8, Vitest 4, Playwright 1.60, Tailwind 4, ESLint 10, Prettier 3         |
| Package manager | npm (`engine-strict=true`)                                                   |
| App code        | None — only `sv` demo files (removed)                                        |
| Environment     | Windows, Node 24, Docker available, no local PostgreSQL install              |

## 1. Key decisions

| Decision              | Choice                                                                                                                                                                           | Why                                                                                                              |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Local database        | **PGlite** (real PostgreSQL compiled to WASM, file-backed) selected by `DATABASE_URL=pglite:./.data/db`                                                                          | Zero-install local dev on any laptop. It _is_ Postgres, not a fake: same SQL, same migrations, same constraints. |
| Production database   | PostgreSQL via `postgres` (postgres.js)                                                                                                                                          | Small, fast, well-supported by Drizzle. Selected by `DATABASE_URL=postgres://…`.                                 |
| ORM / migrations      | Drizzle ORM + drizzle-kit generated SQL migrations                                                                                                                               | Type-safe, SQL-first, no runtime magic.                                                                          |
| Password hashing      | `node:crypto` scrypt (OWASP parameters) with a self-describing hash format and rehash-on-login                                                                                   | No native dependency to break on install/deploy; parameters are upgradable.                                      |
| Sessions              | Opaque random token in an `HttpOnly` cookie; only the SHA-256 of the token is stored                                                                                             | A database leak does not yield usable session tokens. Server-side revocation works.                              |
| Forms                 | SvelteKit form actions + `use:enhance`, Zod on the server                                                                                                                        | Progressive enhancement, no client-side form library.                                                            |
| Remote functions      | Not used                                                                                                                                                                         | Still experimental in SvelteKit 2.63.                                                                            |
| Env variables         | Own Zod-validated `loadConfig(env)`; `$env/dynamic/private` read in exactly one file                                                                                             | Scripts and tests share the same config code; SvelteKit 3's `$app/env` migration touches one file.               |
| Service wiring        | Plain functions receiving an `AppServices` object (db, email, billing, rate limiter, storage, logger)                                                                            | Integration tests build their own services on an in-memory PGlite database — no mocking of the database.         |
| Tenant routing        | Organization in the URL: `/app/[org]/…`                                                                                                                                          | Bookmarkable, works across tabs, and every org-scoped query is explicit about its tenant.                        |
| Authorization         | Role → permission map shared by server and UI; the **server re-checks in every load and action**                                                                                 | Layout loads do not protect form actions in SvelteKit; each entry point calls `requireOrgContext()`.             |
| Rate limiting         | `RateLimiter` interface with `memory` (single process) and `postgres` (shared across instances) stores                                                                           | Real distributed limiting without requiring Redis. The in-memory limitation is documented.                       |
| Email                 | `EmailTransport` interface: `log`, `mailbox` (dev inbox at `/dev/mailbox`), `resend`, `postmark` (HTTP APIs)                                                                     | Runs locally with zero credentials; production providers need no SDK.                                            |
| Billing               | `BillingProvider` interface: `none` and `stripe` (REST + webhook signature verification, no SDK); entitlements from `plans.ts`; subscription state only changes through webhooks | The project runs without Stripe; nothing ever pretends a payment succeeded.                                      |
| Storage               | `StorageProvider` interface with a `local` disk driver for avatars                                                                                                               | Avatars work locally; S3-style drivers are a documented extension point.                                         |
| UI primitives         | Own small component set on native `<dialog>`, `popover`-free menus, Tailwind tokens                                                                                              | No headless-UI dependency; accessible behaviour is owned and tested.                                             |
| Theme                 | `light` / `dark` / `system` stored in `localStorage`, applied by a tiny inline script whose SHA-256 is added to the CSP                                                          | No flash of wrong theme, strict CSP kept.                                                                        |
| Adapter               | `@sveltejs/adapter-node`                                                                                                                                                         | Runs anywhere Node runs; swapping adapters is documented.                                                        |
| Removed from scaffold | Vitest browser mode (`@vitest/browser-playwright`, `vitest-browser-svelte`), redundant `playwright` package, demo routes                                                         | Fewer heavy dependencies; UI is covered by Playwright E2E tests.                                                 |

## 2. Phases

Each phase ends with `npm run check`, `npm run lint`, the relevant tests, and a review pass.

### Phase 1 — Foundation

- Dependencies, adapter-node, scripts, strict config.
- `src/lib/server/config` — Zod env validation with actionable error messages.
- Logger, request IDs, error classes, security headers, CSP.
- Design tokens (light/dark), base UI components, root layout.

### Phase 2 — Database

- Drizzle schema: users, sessions, auth tokens, organizations, memberships, invitations, projects,
  API keys, audit logs, notifications, notification preferences, subscriptions, billing events,
  rate limits.
- Driver switch (PGlite ↔ postgres.js), PGlite single-process lock, migrate / seed / reset / studio
  scripts, `docker-compose.yml` for real Postgres, dev auto-migrate for PGlite only.

### Phase 3 — Authentication

- Registration, login, logout, scrypt hashing, session rotation/sliding expiry, email verification,
  forgot/reset password, password change, email change, session list & revocation.
- Rate limits on every credential endpoint; generic errors to avoid account enumeration where
  practical.

### Phase 4 — Organizations & authorization

- Organizations, memberships, invitations (hashed tokens, expiry), roles (owner/admin/member),
  permission map, role-change rules (last owner protection), organization switching, settings,
  deletion, ownership rules on account deletion.
- Tenant-isolation integration tests.

### Phase 5 — Projects example module

- CRUD, archive/restore, search, filters, pagination, optimistic concurrency (`version`),
  plan-limit enforcement inside a locked transaction, audit entries in the same transaction.

### Phase 6 — API infrastructure

- `/api/v1` with a handler wrapper: auth (API key or session), scopes, Zod parsing, consistent
  envelopes, error mapping, rate limiting, request IDs.
- API keys: generation, hashing, scopes, expiry, revocation, last-used tracking, audit.

### Phase 7 — Notifications & email

- In-app notifications, unread counts, mark read/all, preferences per category, email fan-out.
- Email templates (HTML + text), transports, dev mailbox UI.

### Phase 8 — Billing architecture

- Plans/entitlements config, subscription table, checkout + portal via provider, Stripe webhook
  verification + idempotent event processing, billing page, `billing:set-plan` admin script.

### Phase 9 — Audit & security

- Audit viewer with filters/pagination, personal security log, metadata redaction.
- Data export (user & organization), account deletion workflow.
- `docs/security.md`, `SECURITY_AUDIT.md`.

### Phase 10 — UI/UX polish

- App shell (sidebar, mobile nav, org switcher, user menu, breadcrumbs), command palette
  (Ctrl/Cmd + K), dashboard with real metrics, onboarding flow, empty/loading/error states,
  marketing site, docs renderer, SEO, dark mode.

### Phase 11 — Testing

- Unit: validation, permissions, crypto helpers, rate limiter, webhook signatures, redaction.
- Integration (PGlite, optionally real Postgres via `TEST_DATABASE_URL`): auth, sessions,
  tenant isolation, projects, API keys, invitations, billing events, account deletion.
- E2E (Playwright): registration, login/logout, protected routes, org creation & switching,
  projects CRUD, authorization failure, password reset via dev mailbox, API authentication.

### Phase 12 — Documentation

- README, `docs/*` (getting started → troubleshooting), BILLING.md, environment reference.

### Phase 13 — Commercial packaging

- LICENSE (MIT), COMMERCIALIZATION.md, CHANGELOG.md, VERSIONING.md, THIRD_PARTY_LICENSES.md
  (generated from installed packages), `npm run release` producing a clean archive, CI workflow.

### Phase 14 — Final QA

- Full check/lint/test/e2e/build/audit run, accessibility & responsive review, screenshots from the
  running app, `FINAL_AUDIT.md`.

## 3. Out of scope (documented as extension points, not faked)

- OAuth / social login (architecture notes in `docs/authentication.md`).
- S3-compatible storage driver.
- Real-time push (notifications refresh on navigation and on an interval).
- AI features.

## 4. Status (2026-09-26)

All fourteen phases are complete for v1.0.0. Verification results, including what could not be
verified without external credentials, are recorded in `FINAL_AUDIT.md`; the security review is in
`SECURITY_AUDIT.md`.

| Phase                                                                          | Status                                             |
| ------------------------------------------------------------------------------ | -------------------------------------------------- |
| 1 Foundation · 2 Database · 3 Authentication · 4 Organizations & authorization | Done                                               |
| 5 Projects module · 6 API infrastructure · 7 Notifications & email             | Done                                               |
| 8 Billing architecture                                                         | Done (Stripe calls unverified without credentials) |
| 9 Audit & security · 10 UI/UX polish · 11 Testing                              | Done                                               |
| 12 Documentation · 13 Commercial packaging · 14 Final QA                       | Done                                               |

Deviations from the original plan: API handlers moved to `src/lib/server/api/v1/` so tests can run
them; a `Dockerfile` was added after the deployment guide's example was verified; the dev/preview
servers bind to `127.0.0.1` because IPv6 loopback was unavailable on the development machine.
