# SaaSForge by YOUTHs

**Production-ready SaaS infrastructure for SvelteKit.** SaaSForge by YOUTHs helps developers launch production-ready SaaS applications faster by providing authentication, organizations, permissions, APIs, testing infrastructure and professional architecture out of the box. Everything is implemented end to end, tested against real PostgreSQL, and documented so you can start building your product on day one.

An official product of [YOUTHs](https://github.com/YOUTHsOrg) (Youth Opportunities United Through Human Skills).

![SaaSForge dashboard](static/screenshots/dashboard-light.png)

> Screenshots in this README are captured from the running app with the included development seed data (`npm run screenshots`).

## Quick start

Extract the archive, open a terminal in the extracted folder (the one with `package.json`), then:

```sh
npm install
npm run setup     # creates .env, validates it, migrates and seeds development data
npm run dev       # http://localhost:5173
```

No Docker, database server or third-party accounts required: local development uses **PGlite** (real PostgreSQL compiled to WebAssembly, stored in `.data/`), and emails land in a local **dev mailbox** at `/dev/mailbox`.

Sign in with a seeded account — password `saasforge-demo-2026`:

| Account              | Role                                  |
| -------------------- | ------------------------------------- |
| `avery@example.com`  | Owner of Acme Labs (Pro plan)         |
| `jordan@example.com` | Admin in Acme Labs                    |
| `sam@example.com`    | Member in Acme Labs                   |
| `morgan@example.com` | Owner of Riverbend Studio (Free plan) |

These are fictional development accounts, listed on the sign-in page under `npm run dev`. Seeding refuses to run in production or against a non-local database. Requirements: **Node.js 22.12+**.

## What's included

| Area                | What you get                                                                                                                                                                                                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Authentication**  | Sign-up, sign-in, sign-out, Google & GitHub OAuth 2.0 + PKCE, TOTP two-factor authentication with single-use recovery codes, email verification, forgot/reset password, password change, email change with confirmation, per-device session list and revocation. scrypt password hashing; hashed, sliding, `__Host-` cookie sessions. |
| **Organizations**   | Multi-tenant workspaces in the URL (`/app/<org>`), switcher, invitations by email (hashed tokens, expiry, resend/revoke), owner/admin/member roles, last-owner protection, settings, JSON export, deletion.                                                                                                                           |
| **Authorization**   | One permission map shared by server and UI; guards in every load, action and endpoint; tenant isolation verified by tests, including a route-level test that calls every `/app` entry point as an outsider, a signed-out visitor and a plain member.                                                                                  |
| **Example module**  | _Projects_: CRUD, archive/restore, search, filters, pagination, optimistic concurrency, plan limits under a row lock, audit trail, notifications. The template for your own features.                                                                                                                                                 |
| **REST API**        | `/api/v1` with bearer API keys, scopes, strict validation, consistent JSON errors, request ids, per-key rate limits.                                                                                                                                                                                                                  |
| **API keys**        | 256-bit keys shown once and stored as hashes, scoped, expiring, revocable, audited.                                                                                                                                                                                                                                                   |
| **Audit log**       | Security and business events written in the same transaction as the change, with redacted metadata, filters and pagination; personal security log per user.                                                                                                                                                                           |
| **Notifications**   | In-app notifications with live Server-Sent Events (SSE) push, unread counts, and per-category in-app/email preferences.                                                                                                                                                                                                               |
| **Storage**         | Pluggable file storage with local disk and zero-dependency S3-compatible (AWS SigV4 for S3, R2, MinIO, B2) drivers, magic-byte validation, and sandboxed serving.                                                                                                                                                                     |
| **Background jobs** | PostgreSQL-backed job queue (`FOR UPDATE SKIP LOCKED`) with exponential-backoff retries and a CLI worker (`npm run worker`).                                                                                                                                                                                                          |
| **i18n**            | Typed internationalization (`en`, `es`) with SSR `<html lang>`, `Accept-Language` detection, cookie persistence, and a locale switcher.                                                                                                                                                                                               |
| **Email**           | Service with HTML + text templates; transports for a dev mailbox, logging, Resend and Postmark.                                                                                                                                                                                                                                       |
| **Billing**         | Plans and entitlements in one file, subscription state driven only by signed webhooks, Stripe adapter (Checkout, Portal, webhooks), idempotent event processing, manual plan grants. Runs fine without any provider.                                                                                                                  |
| **Rate limiting**   | Provider-independent limiter with in-memory and PostgreSQL stores.                                                                                                                                                                                                                                                                    |
| **UX**              | Responsive app shell with mobile navigation, command palette (Ctrl/⌘ + K) with live search, onboarding, dark mode, empty/loading/error states, accessible forms, dialogs and menus.                                                                                                                                                   |
| **Operations**      | Validated configuration with actionable errors, `npm run doctor`, health endpoint, structured logs, cleanup job, release packaging.                                                                                                                                                                                                   |
| **Marketing site**  | Prerendered landing page, Terms of Service (`/terms`), Privacy Policy (`/privacy`), and `/docs` generated from this repository's `docs/` folder, with SEO metadata, sitemap and robots.txt.                                                                                                                                           |

<p>
  <img src="static/screenshots/projects.png" alt="Projects list with search, status filters and pagination" width="49%">
  <img src="static/screenshots/command-palette.png" alt="Command palette searching projects" width="49%">
</p>
<p>
  <img src="static/screenshots/audit-log.png" alt="Audit log with filters" width="49%">
  <img src="static/screenshots/dashboard-dark.png" alt="Dashboard in dark mode" width="49%">
</p>

## Stack

SvelteKit 2 · Svelte 5 (runes) · TypeScript (strict) · Drizzle ORM · PostgreSQL / PGlite · Zod · Tailwind CSS 4 · Lucide icons · Vitest · Playwright · adapter-node.

Runtime dependencies are deliberately few: `drizzle-orm`, `postgres`, `@electric-sql/pglite`, `zod`. Stripe, Resend and Postmark are called over plain HTTP — no SDKs.

## Architecture

```text
Browser / API client
   │
hooks.server.ts ── request id · session → locals.user · security headers · error handling
   │
Routes ── +page.server.ts (loads + form actions) · +server.ts (/api/v1, webhooks, exports)
   │
Guards ── requireUser · requireOrgContext(permission) · requireFeature · API key + scopes
   │
Services ── business rules · transactions · audit entries · plan limits · notifications
   │
Drizzle ORM ──► PostgreSQL (PGlite locally)

Providers behind interfaces: email · billing · storage · rate limiting
```

Read [docs/architecture.md](docs/architecture.md) for the reasoning behind each decision.

## Documentation

The same Markdown files are served at `/docs` in the running app.

| Start here                                 | Core                                       | Integrations                           | Operations                                 |
| ------------------------------------------ | ------------------------------------------ | -------------------------------------- | ------------------------------------------ |
| [Getting started](docs/getting-started.md) | [Authentication](docs/authentication.md)   | [REST API](docs/api.md)                | [Security](docs/security.md)               |
| [Architecture](docs/architecture.md)       | [Authorization](docs/authorization.md)     | [API keys](docs/api-keys.md)           | [Testing](docs/testing.md)                 |
| [Configuration](docs/configuration.md)     | [Organizations](docs/organizations.md)     | [Billing](docs/billing.md)             | [Deployment](docs/deployment.md)           |
| [Customization](docs/customization.md)     | [Database](docs/database.md)               | [Email](docs/email.md)                 | [Troubleshooting](docs/troubleshooting.md) |
| [Brand](docs/brand.md)                     | [Projects module](docs/projects-module.md) | [Notifications](docs/notifications.md) | [Upgrading](docs/upgrading.md)             |
|                                            |                                            |                                        | [Contributing](docs/contributing.md)       |

Also in the root folder: `BILLING.md` (production billing setup), `SECURITY_AUDIT.md` (security reviews, findings and residual risks), `VERSIONING.md`, `CHANGELOG.md`, `THIRD_PARTY_LICENSES.md`.

## Turning it into your SaaS

1. **Rebrand** — product name, owner attribution and links in `src/lib/config/brand.ts`, colors in `src/app.css`, logo in `src/lib/components/brand/Logo.svelte` ([Customization](docs/customization.md), [Brand](docs/brand.md)). Set `owner` to `null` in `brand.ts` to remove the "by YOUTHs" attribution from your product.
2. **Define plans** — `src/lib/config/plans.ts`, then connect Stripe when you are ready ([Billing](docs/billing.md)).
3. **Build your domain** — copy the Projects module: schema → migration → service → routes → tests ([Projects module](docs/projects-module.md)).
4. **Deploy** — any Node host plus PostgreSQL and an email provider ([Deployment](docs/deployment.md)).

## Scripts

| Command                                                                     | Purpose                                                                      |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`                                                               | Development server                                                           |
| `npm run setup` / `npm run doctor`                                          | First-time setup / diagnose configuration                                    |
| `npm run check` / `npm run lint`                                            | Type-check / Prettier + ESLint                                               |
| `npm test`                                                                  | Unit + integration tests (real PostgreSQL via PGlite)                        |
| `npm run test:e2e` / `test:e2e:all`                                         | Build and run the Playwright suite (Chromium / Chromium, Firefox and WebKit) |
| `npm run db:migrate` · `db:generate` · `db:seed` · `db:reset` · `db:studio` | Database workflow                                                            |
| `npm run db:up` / `db:down`                                                 | Optional PostgreSQL in Docker                                                |
| `npm run billing:set-plan -- --org acme --plan pro`                         | Grant a plan without a payment provider                                      |
| `npm run maintenance:cleanup`                                               | Remove expired sessions, tokens and rate-limit rows                          |
| `npm run verify`                                                            | Everything CI checks                                                         |
| `npm run release`                                                           | Build the distribution archive                                               |

## Testing

- **90 unit tests** — validation, permissions and role rules, password hashing and load shedding, rate limiting, webhook signatures, email transports and the dev-mailbox policy, configuration, utilities.
- **106 integration tests** — services and API handlers against a real PostgreSQL database (in-process PGlite, or a PostgreSQL server via `TEST_DATABASE_URL`): a dedicated tenant-isolation suite, a route-guard matrix that calls every `/app` load, action and endpoint as a signed-out visitor, an outsider and a plain member, concurrency tests, and log redaction.
- **25 end-to-end tests** — Playwright against the production build: sign-up and onboarding, sign-in, password reset through the mailbox, organizations, invitations, roles, projects, permission denials, CSRF, the dev mailbox not being served, API keys, command palette, and automated accessibility checks (axe-core, WCAG 2.x A/AA rules) on every main page in light and dark mode.

CI (`.github/workflows/ci.yml`) runs all of them (end-to-end in Chromium), plus the integration suite on a PostgreSQL 17 service container. No paid services or secrets needed. `npm run test:e2e:all` also runs Firefox and WebKit.

## External provider verification

The Stripe checkout/portal calls, S3-compatible storage driver, Google/GitHub OAuth flows, and Resend/Postmark email transports are implemented against the providers' documented HTTP APIs and covered by unit/integration tests, but must be verified with your own credentials before going live — see `BILLING.md` and [Email](docs/email.md). Review the starter `/terms` and `/privacy` templates with counsel before accepting production users.

## About YOUTHs

SaaSForge is created and published by **YOUTHs** — Youth Opportunities United Through Human Skills — a youth-driven organization that builds technology products while creating opportunities for young developers and designers to gain practical, real-project experience. _Unite • Inspire • Impact._

GitHub: [YOUTHsOrg](https://github.com/YOUTHsOrg)

## License

MIT — Copyright (c) 2026 YOUTHs (Youth Opportunities United Through Human Skills). See `LICENSE`. Third-party packages keep their own licenses (`THIRD_PARTY_LICENSES.md`).
"# sveltekit-sass-starter-kit"
