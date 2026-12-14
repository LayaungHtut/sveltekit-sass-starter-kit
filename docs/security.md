# Security

This page lists the protections SaaSForge implements, what they rely on, and what you must review for your own deployment. It describes engineering measures — it is **not** a certification, a penetration-test report or a compliance statement. `SECURITY_AUDIT.md` in the repository root records the review performed on this release.

## Summary

| Threat                             | Protection                                                                                                                                                                                                        | Where                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Password database leak             | scrypt hashes (OWASP parameters, per-user salt, upgradable)                                                                                                                                                       | `server/auth/password.ts`                                  |
| Session theft from the database    | Only SHA-256 of session tokens is stored                                                                                                                                                                          | `server/auth/sessions.ts`                                  |
| Session theft in the browser       | `HttpOnly`, `SameSite=Lax`, `Secure`/`__Host-` cookie in production; strict CSP                                                                                                                                   | `server/auth/cookies.ts`, `vite.config.ts`                 |
| Session fixation                   | New session on every sign-in; rotation on password change                                                                                                                                                         | `services/auth.ts`                                         |
| Credential stuffing / brute force  | Per-IP and per-account rate limits; timing-equalized failures                                                                                                                                                     | `services/auth.ts`, `server/rate-limit`                    |
| Account enumeration                | Generic sign-in errors; identical "forgot password" response                                                                                                                                                      | `services/auth.ts`                                         |
| CSRF                               | SvelteKit origin check on form posts; `SameSite=Lax`; logout is POST-only; the API uses bearer keys, not cookies                                                                                                  | SvelteKit, `routes/logout`                                 |
| XSS                                | Svelte escapes output; no user HTML is rendered; CSP without `unsafe-inline` scripts; the one `{@html}` renders trusted docs at build time                                                                        | `vite.config.ts`, `routes/(marketing)/docs`                |
| Clickjacking                       | `frame-ancestors 'none'` and `X-Frame-Options: DENY`                                                                                                                                                              | `vite.config.ts`, `hooks.server.ts`                        |
| SQL injection                      | Parameterized queries through Drizzle; `LIKE` wildcards escaped                                                                                                                                                   | `services/*`                                               |
| IDOR / tenant breakout             | Every tenant query filters by the organization id from the guard; foreign ids → 404; tested                                                                                                                       | `services/*`, `tests/integration/tenant-isolation.test.ts` |
| Privilege escalation               | Permission map; role-change rules (no self-promotion, admins cannot touch owners, last-owner protection) under a row lock                                                                                         | `authz/permissions.ts`, `services/organizations.ts`        |
| Mass assignment                    | Services take explicit fields; API bodies use strict schemas that reject unknown keys                                                                                                                             | `validation/*`                                             |
| Open redirects                     | `redirectTo` accepted only as a same-origin path; notification links internal only                                                                                                                                | `utils/safe-redirect.ts`, `services/notifications.ts`      |
| Token leakage                      | Single-use hashed tokens with expiry; `Referrer-Policy: no-referrer` on token pages; POST to consume                                                                                                              | `server/auth/tokens.ts`                                    |
| API key leakage                    | Hashed at rest, shown once, prefixed for scanners, scoped, expiring, revocable, audited                                                                                                                           | `services/api-keys.ts`                                     |
| Malicious uploads                  | Size limit, type from magic bytes (no SVG), random keys, served with `nosniff` and `sandbox` CSP                                                                                                                  | `server/storage`, `routes/media`                           |
| Secrets in logs                    | Logger and audit metadata redact keys such as `password`, `token`, `secret`, `apiKey`, `cookie`; bound values of failed SQL queries are stripped from logged errors; token segments are removed from logged paths | `server/redact.ts`                                         |
| Error disclosure                   | Unexpected errors show a generic message and a request id; stack traces only in server logs                                                                                                                       | `hooks.server.ts`, `api/handler.ts`                        |
| Forged billing events              | HMAC signature verification with 5-minute tolerance; idempotent processing; stale events ignored                                                                                                                  | `billing/stripe.ts`, `services/billing.ts`                 |
| Misconfiguration                   | Startup validation refuses insecure production settings (non-https URL, dev email transport, disabled rate limits) and warns about a missing `ORIGIN` or a built server running with a non-production `APP_ENV`   | `server/config`, `server/runtime.ts`                       |
| Password-hashing exhaustion        | At most N−1 concurrent scrypt hashes for a libuv pool of N threads, bounded queue, fast 503 beyond it                                                                                                             | `server/auth/password.ts`                                  |
| Development features in production | The dev mailbox and the demo-account list are served only by `vite dev`, never by a built server; demo data is never seeded into a production or remote database                                                  | `email/dev-mailbox.ts`, `scripts/db/seed.ts`               |
| Missing guards on new routes       | A test calls every `/app` load, action and endpoint as a signed-out visitor, an outsider and a plain member                                                                                                       | `tests/integration/route-guards.test.ts`                   |

## Details

### Authentication and sessions

See [Authentication](./authentication.md). Registration intentionally reveals "email already registered" (rate limited); change `registerUser` if you need strict enumeration resistance.

### Authorization and tenant isolation

See [Authorization](./authorization.md). The single most important rule for your own code: **take the organization id from `requireOrgContext()` (or the API key), and filter every query by it.** Add each new tenant-owned resource to `tenant-isolation.test.ts`.

`tests/integration/route-guards.test.ts` discovers every route module under `src/routes/app` and `src/routes/onboarding` and calls each load, form action and endpoint as a signed-out visitor (must redirect to sign-in), as a member of a different organization (must get 404) and — for the admin-only entry points listed in the file — as a plain member (must get 403). New routes are covered automatically; when you add an admin-only route, add it to `MEMBER_REFUSED` there.

### CSRF

SvelteKit rejects cross-origin `POST`/`PUT`/`PATCH`/`DELETE` requests with form content types (`csrf.trustedOrigins` is empty). Together with `SameSite=Lax` cookies this covers form actions. JSON endpoints that use the session cookie (`/app/[org]/search`, exports) are `GET` and read-only. The `/api/v1` endpoints authenticate with `Authorization: Bearer`, which browsers never attach automatically. The CSRF check applies to production builds; `vite dev` skips it.

### Content Security Policy

Configured in `vite.config.ts`:

```text
default-src 'self'; script-src 'self' 'nonce-…' 'sha256-<theme script>'; style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self';
form-action 'self' https://checkout.stripe.com https://billing.stripe.com;
frame-ancestors 'none'; base-uri 'self'; object-src 'none'
```

- Scripts: SvelteKit adds nonces (dynamic pages) or hashes (prerendered pages). The theme script in `app.html` is allowed by its hash, computed automatically at build time.
- `style-src 'unsafe-inline'` is needed for Svelte transitions and `style:` directives. Inline styles cannot execute script, but you may tighten this if you remove transitions.
- If you add analytics, fonts, images or APIs from other origins, add them to the matching directive.
- Prerendered pages (landing page, docs) carry the CSP in a `<meta>` tag, where `frame-ancestors` is ignored; set `X-Frame-Options` / CSP headers at your proxy or CDN for static files if you serve them separately.

### Other headers

`hooks.server.ts` adds `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`, a restrictive `Permissions-Policy`, `Strict-Transport-Security` on HTTPS in production, and `Cache-Control: private, no-store` on responses for signed-in users.

### Rate limiting

Limits are defined in one place (`RATE_LIMITS`). IP-based limits need the real client IP: behind a proxy, set `ADDRESS_HEADER` (and `XFF_DEPTH`) for adapter-node, otherwise every request appears to come from the proxy. Use `RATE_LIMIT_STORE=postgres` when running more than one instance.

### Logging

Logs are structured JSON in production. Context objects are redacted by key name, URL paths have token-like segments replaced, and errors are serialized without the bound parameters Drizzle puts in failed-query messages (those would otherwise include password hashes, emails and token hashes). Provider failures (Stripe, email) are logged with the provider's status and message even though users only see a friendly error. Logs still contain user ids, emails in some messages and IP addresses: treat them as personal data.

### Password hashing under load

scrypt runs on Node's libuv thread pool, which file reads, DNS lookups and compression share. `password.ts` runs at most `UV_THREADPOOL_SIZE − 1` hashes at once (so other work is never starved) and queues at most 16 per slot; beyond that, sign-in, registration and password changes answer "The service is busy" (HTTP 503) immediately instead of queueing without limit. On servers with many cores, raise `UV_THREADPOOL_SIZE` (e.g. `UV_THREADPOOL_SIZE=8`) to allow more parallel hashing.

### Development conveniences

The dev mailbox (`/dev/mailbox`, which contains sign-in and reset links) and the demo-account list on the sign-in page are only served by the Vite development server. A built server (`node build`, Docker) never serves them, whatever `APP_ENV` says — a client-address check is not enough, because behind a reverse proxy on the same host every request comes from `127.0.0.1`. The seed script refuses production and non-local databases, because the demo accounts share a published password.

### Audit log

Security and business events are written in the same transaction as the change they describe (see [Organizations](./organizations.md) and the `AUDIT_ACTIONS` catalogue). Metadata is redacted. Entries cannot be edited or deleted through the app; a database administrator still can — for tamper evidence, ship the table to write-once storage or an external log service.

### Account deletion

- Requires the password, typing `DELETE` and an acknowledgement.
- Refused while the user is the only owner of an organization with other members.
- Refused while an organization that would be deleted with the account (or deleted directly) has a provider subscription that still renews — deleting it would remove the only link to the billing portal while the customer keeps being charged. Canceled subscriptions, subscriptions set to end at the period end, and manually granted plans do not block.
- Deletes the user, sessions, tokens, memberships, notifications, preferences, the personal security log, avatar file, and organizations where they were the only member.
- Keeps their past actions in other organizations' audit logs but replaces the actor label, IP address and user agent (`ANONYMIZE_AUDIT_ON_ACCOUNT_DELETION` in `services/account.ts`). Decide with your legal counsel whether that matches your retention obligations.

### Data export

Users can download their data; owners and admins can export their organization. Exports never include password hashes, token hashes or API key hashes. Exports are audited.

## Dependencies

`npm audit` findings at release time are recorded in `SECURITY_AUDIT.md`. Keep dependencies current (`npm outdated`), and run `npm audit` in CI.

## What you must do for production

- [ ] Serve only over HTTPS; set `APP_URL` and `ORIGIN` to the public https origin.
- [ ] Configure a real email provider and verify delivery.
- [ ] Use PostgreSQL (not PGlite) with TLS, least-privilege credentials and backups you have restored at least once.
- [ ] Set `ADDRESS_HEADER`/`XFF_DEPTH` correctly behind your proxy; use `RATE_LIMIT_STORE=postgres` for multiple instances.
- [ ] Keep secrets in your platform's secret store, never in the repository or client code.
- [ ] Schedule `npm run maintenance:cleanup`.
- [ ] Review logs retention and where logs are shipped (they contain IPs and emails).
- [ ] Complete the Stripe test-mode checklist if you take payments.
- [ ] Add your own terms of service, privacy policy and cookie notice (none are included).
- [ ] Consider a professional penetration test before handling sensitive data.

## Reporting vulnerabilities

Replace this section with your own disclosure policy (for example a `security@` address and a `/.well-known/security.txt` file).
