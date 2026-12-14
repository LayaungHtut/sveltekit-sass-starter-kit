# Testing

Three layers, all runnable locally without external services.

| Layer       | Runner     | Location                         | What it covers                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------- | ---------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit        | Vitest     | `tests/unit`, `src/**/*.test.ts` | Pure logic: validation, permissions and role rules, password hashing, rate limiter, webhook signatures, email transports, configuration, utilities                                                                                                                                                                                                                                              |
| Integration | Vitest     | `tests/integration`              | Services and API handlers against a **real PostgreSQL** database: auth flows, sessions, tenant isolation, organizations, invitations, projects, plan limits, concurrency, API, billing events, account deletion, exports, notifications, log redaction; plus a **route-guard matrix** that calls every `/app` load, action and endpoint as a signed-out visitor, an outsider and a plain member |
| End-to-end  | Playwright | `tests/e2e`                      | The production build (Chromium by default; Firefox and WebKit on request): sign-up and onboarding, sign-in/out, password reset via the mailbox files, organizations, invitations, projects, permission denials, CSRF, dev mailbox not served, API keys, command palette, and **automated accessibility checks** (axe-core, WCAG 2.x A/AA rules) on every main page in light and dark mode       |

```sh
npm test                  # unit + integration
npm run test:unit
npm run test:integration
npm run test:e2e          # builds the app, then runs Playwright
npm run test:e2e:install  # one-time: downloads Chromium for Playwright
npm run test:e2e:all      # the same suite in Chromium, Firefox and WebKit (run `npx playwright install` first)
```

Playwright's WebKit build needs extra system libraries on some Windows machines (it fails to launch with `Host system is missing dependencies`); run WebKit on macOS, Linux or in CI in that case. Firefox is slower than Chromium; run the cross-browser suite on an otherwise idle machine to avoid timeouts.

Automated accessibility rules find a useful share of problems (contrast, missing names and labels, landmark and ARIA mistakes) but not all of them. Keyboard and screen-reader checks by a person are still needed; the E2E suite covers keyboard use of the command palette, menus and dialogs.

## Integration tests use a real database

`tests/integration/helpers.ts` gives each test file its own freshly migrated database:

- by default an **in-memory PGlite** instance (PostgreSQL in-process — nothing to install),
- or, when `TEST_DATABASE_URL` is set, a throwaway database created on that PostgreSQL server and dropped afterwards.

```sh
npm run db:up
TEST_DATABASE_URL=postgres://saasforge:saasforge@localhost:5432/saasforge npm run test:integration
```

Run against a real server before releasing: PGlite runs everything on one connection, so concurrency tests (plan-limit races, concurrent role changes) only exercise the row locks on a real server. CI runs the suite both ways.

Only the **email transport** is replaced, by a capture transport that records messages (tests read reset links from it). Everything else — queries, constraints, transactions, rate limiting, API handlers — is the production code.

Useful helpers: `setupTestContext({ env, billing, rateLimiter })`, `createUser`, `createOrgWithOwner`, `addMember`, `orgContext`, `tokenFromEmail`, `callApi(handler, { method, path, key, body, params })`.

## End-to-end tests

`playwright.config.ts` builds the app, then starts `node build` (adapter-node — the same artifact you deploy) on `http://127.0.0.1:4173` with:

- a dedicated PGlite database in `.data/e2e/db`, deleted, migrated and seeded before every run (`scripts/e2e/prepare.ts` refuses to touch any other database),
- the mailbox transport writing to `.data/e2e/mailbox` (tests read password-reset and verification links from there),
- `APP_ENV=test` and rate limiting disabled.

Tests create their own users with unique emails and use the seeded accounts for role scenarios. On failure, traces and screenshots are kept (`npx playwright show-report`).

## Writing tests for your feature

1. **Unit-test** pure rules (validation schemas, permission helpers, calculations).
2. **Integration-test** the service: happy path, validation errors, permission-dependent rules, plan limits, and **add the resource to `tenant-isolation.test.ts`**. Your new routes under `src/routes/app` are picked up by `route-guards.test.ts` automatically; add admin-only ones to its `MEMBER_REFUSED` list.
3. If it has an API, test through the real handler with `callApi`.
4. Add one **Playwright** test for the main UI flow.

Avoid mocking the thing under test. If a dependency is external (an HTTP provider), test the adapter against the provider's documented request format with a stubbed `fetch` (see `tests/unit/email.test.ts`, `stripe.test.ts`) and verify the real integration manually with test credentials.

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request:

1. `check`, `lint`, unit and integration tests (PGlite), production build;
2. integration tests against a PostgreSQL 17 service container;
3. the Playwright suite (report uploaded as an artifact on failure);
4. `npm audit --omit=dev` (reported, non-blocking).

No paid services or secrets are needed.
