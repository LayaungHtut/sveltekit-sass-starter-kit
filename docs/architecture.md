# Architecture

SaaSForge is a single SvelteKit application. It is deliberately boring: server-rendered pages, form actions, a small JSON API, and plain TypeScript functions for the business logic. There is no client-side state library, no GraphQL layer and no dependency injection framework.

## Request flow

```text
Browser / API client
        │
        ▼
src/hooks.server.ts ──── request id · session cookie → locals.user · security headers
        │
        ▼
Route (src/routes/…)
  +page.server.ts   load() + form actions      ← the web UI
  +server.ts        JSON endpoints             ← /api/v1, webhooks, exports
        │
        ▼
Guards (src/lib/server/http/guards.ts, src/lib/server/api/handler.ts)
  requireUser · requireOrgContext(permission) · requireFeature · API key + scopes
        │
        ▼
Services (src/lib/server/services/*.ts)
  business rules · transactions · audit entries · plan limits · notifications
        │
        ▼
Drizzle ORM (src/lib/server/db) ──► PostgreSQL (PGlite locally, any Postgres in production)

Providers behind interfaces: email · billing · storage · rate limiting
```

### Routes stay thin

A typical action parses the form, calls one service function, and maps the result:

```ts
create: async (event) => {
	const ctx = await requireOrgContext(event, 'project:create'); // who + which tenant + may they?
	const formData = await event.request.formData();
	const parsed = parseForm(createProjectSchema, formData); // Zod, server-side
	if (!parsed.ok) return parsed.failure; // 400 with field errors

	const result = await runAction(
		() => createProject(useServices(), scope, parsed.data, meta),
		formData
	);
	if (isFailure(result)) return result; // service errors → fail(status, { message })
	redirect(303, `/app/${ctx.organization.slug}/projects/${result.id}`);
};
```

### Guards run in every entry point

SvelteKit runs form actions and `+server.ts` handlers **without** running layout loads, and runs page and layout loads in parallel. A permission check in a layout therefore protects nothing by itself. Every load, action and endpoint in SaaSForge calls a guard itself. The guards cache per request, so calling them repeatedly is cheap. See [Authorization](./authorization.md).

### Services are plain functions

Services receive their dependencies as an argument instead of importing singletons:

```ts
export async function createProject(s: AppServices, scope: ProjectScope, input, meta) { … }
```

`AppServices` (`src/lib/server/services/container.ts`) holds the configuration, database, logger, email service, billing provider, rate limiter and storage. The SvelteKit server builds one instance at startup (`src/lib/server/runtime.ts`); CLI scripts and tests build their own. That is why the integration tests can run the real service code against a fresh PostgreSQL database without mocking it.

### Errors

Services throw typed errors from `src/lib/server/errors.ts` (`ValidationError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `PlanLimitError`, `RateLimitError`, `ProviderError`…). Their messages are written for end users. The edges translate them:

| Edge         | Translation                                                                 |
| ------------ | --------------------------------------------------------------------------- |
| Form actions | `runAction()` → `fail(status, { message, errors })`, shown by `FormMessage` |
| API routes   | `apiRoute()` → `{ "error": { "code", "message", "details", "requestId" } }` |
| Page loads   | `loadOrError()` → SvelteKit `error(status, message)` → `+error.svelte`      |

Anything that is not an `AppError` is treated as a bug: logged with its stack and request id, shown to users as a generic message with a reference id (`handleError` in `hooks.server.ts`).

## Directory layout

```text
src/
  app.css                    design tokens (colors, fonts) for light and dark mode
  app.html                   HTML shell, including the theme bootstrap script
  hooks.server.ts            startup, sessions, security headers, error handling
  lib/
    authz/                   roles, permissions, API scopes (shared by server and UI)
    components/              UI primitives (ui/), app shell (app/), brand, projects
    config/                  brand, feature flags, plans, notifications, audit actions
    docs/                    renders docs/*.md for the /docs pages
    forms/                   progressive-enhancement helper for forms
    stores/                  toast and theme state (browser only)
    utils/                   formatting, pagination, slugs, safe redirects
    validation/              Zod schemas shared by forms and the API
    server/
      api/                   API handler wrapper, serializers, v1 handlers
      auth/                  passwords, sessions, one-time tokens, cookies
      billing/               billing provider interface + Stripe adapter
      config/                environment validation
      db/                    Drizzle schema and database client
      email/                 email service, templates, transports
      http/                  guards, form parsing, flash messages
      rate-limit/            rate limiter + memory and PostgreSQL stores
      services/              business logic (one file per area)
      storage/               file storage interface + local disk driver
      runtime.ts             the server's service container
  routes/
    (marketing)/             landing page and /docs (prerendered)
    (auth)/                  sign in, sign up, password reset, verification
    app/                     the application (authenticated)
      [org]/                 organization-scoped pages
      settings/              personal settings
    api/                     /api/v1, /api/health, /api/webhooks/billing
    onboarding/              first-run flow
    invite/[token]/          invitation landing page
drizzle/                     generated SQL migrations
scripts/                     setup, doctor, database, release and maintenance scripts
tests/
  unit/                      pure logic
  integration/               services and API against real PostgreSQL
  e2e/                       Playwright against the production build
docs/                        this documentation
```

## Key design decisions

| Decision                                           | Why                                                                                                                              |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Organization in the URL** (`/app/acme/projects`) | Bookmarkable, works in several tabs at once, and every tenant-scoped query receives the organization id explicitly.              |
| **Opaque server-side sessions**                    | Revocable (sign out everywhere, per-device session list), no token-refresh logic in the browser. Only a hash is stored.          |
| **Form actions over client fetches**               | Works without JavaScript, keeps validation and authorization on the server, less client code.                                    |
| **PGlite for development**                         | Real PostgreSQL without installing anything; the same migrations run in production.                                              |
| **Providers behind small interfaces**              | Email, billing, storage and rate limiting can be swapped without touching business logic.                                        |
| **Permission map instead of role checks**          | Code asks "may this member delete projects?", not "is this member an admin?", so changing what a role can do is a one-line edit. |
| **No remote functions (yet)**                      | SvelteKit remote functions are still experimental; form actions and endpoints are stable.                                        |

## Where to go next

- [Projects module](./projects-module.md) walks through every layer of one feature.
- [Database](./database.md) covers the schema, migrations and transactions.
- [Security](./security.md) lists the protections and what they rely on.
