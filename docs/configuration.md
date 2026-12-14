# Configuration

All configuration comes from environment variables and is validated once, at startup, by `loadConfig()` in `src/lib/server/config/index.ts`. Invalid or missing values stop the app with a list of problems and how to fix them — for example:

```text
Invalid configuration:
  • APP_URL must use https:// in production.
  • EMAIL_PROVIDER must be a delivery provider in production (resend or postmark); "mailbox" would never deliver password-reset or verification emails.
```

Run `npm run doctor` at any time to check the current environment, database connection and pending migrations.

Nothing else in the codebase reads `process.env`. `src/lib/server/runtime.ts` passes SvelteKit's `$env/dynamic/private` to `loadConfig()`; CLI scripts pass `process.env` after loading `.env`.

## Variables

### Application

| Variable    | Default                                                   | Description                                                                                                              |
| ----------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `APP_ENV`   | `development` under `npm run dev`, otherwise `production` | `development`, `test` or `production`. Production enables stricter validation.                                           |
| `APP_URL`   | `http://localhost:5173`                                   | Public origin. Used for links in emails, canonical URLs and the sitemap. **Required in production**, must be `https://`. |
| `LOG_LEVEL` | `debug` in development, `info` otherwise                  | `debug`, `info`, `warn` or `error`. Logs are JSON outside development.                                                   |

### Database

| Variable                | Default                                            | Description                                                                                                          |
| ----------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | —                                                  | **Required.** `pglite:./.data/db` (local PGlite directory), `pglite:memory`, or `postgres://user:pass@host:5432/db`. |
| `DATABASE_AUTO_MIGRATE` | `true` for PGlite outside production, else `false` | Apply pending migrations at startup. In production, run `npm run db:migrate` as a release step instead.              |
| `DATABASE_POOL_MAX`     | `10`                                               | Maximum PostgreSQL connections per app instance.                                                                     |

### Email

| Variable                | Default                          | Description                                                                                                                             |
| ----------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `EMAIL_PROVIDER`        | `mailbox` in development         | `mailbox` (dev inbox at `/dev/mailbox`), `log` (print to the log), `resend`, or `postmark`. Production requires `resend` or `postmark`. |
| `EMAIL_FROM`            | `SaaSForge <no-reply@localhost>` | Sender. Required for real providers; the domain must be verified with your provider.                                                    |
| `MAILBOX_DIR`           | `.data/mailbox`                  | Where the `mailbox` transport writes messages.                                                                                          |
| `RESEND_API_KEY`        | —                                | Required when `EMAIL_PROVIDER=resend`.                                                                                                  |
| `POSTMARK_SERVER_TOKEN` | —                                | Required when `EMAIL_PROVIDER=postmark`.                                                                                                |

### Billing

| Variable                 | Default | Description                                                                              |
| ------------------------ | ------- | ---------------------------------------------------------------------------------------- |
| `BILLING_PROVIDER`       | `none`  | `none` or `stripe`. See [Billing](./billing.md).                                         |
| `STRIPE_SECRET_KEY`      | —       | Required for Stripe. Use a restricted key where possible.                                |
| `STRIPE_WEBHOOK_SECRET`  | —       | Signing secret of your webhook endpoint (`whsec_…`).                                     |
| `STRIPE_PRICE_<PLAN_ID>` | —       | One Stripe Price ID per paid plan in `src/lib/config/plans.ts`, e.g. `STRIPE_PRICE_PRO`. |

### Storage

| Variable            | Default         | Description                                                          |
| ------------------- | --------------- | -------------------------------------------------------------------- |
| `STORAGE_PROVIDER`  | `local`         | `local` (files on disk) or `none` (uploads disabled).                |
| `STORAGE_LOCAL_DIR` | `.data/uploads` | Directory for uploaded files. Use a persistent volume in production. |

### Rate limiting

| Variable              | Default                                           | Description                                                                |
| --------------------- | ------------------------------------------------- | -------------------------------------------------------------------------- |
| `RATE_LIMIT_STORE`    | `memory` in development, `postgres` in production | `memory` counts per process; `postgres` shares counters across instances.  |
| `RATE_LIMIT_DISABLED` | `false`                                           | Turns rate limiting off (the E2E suite does this). Rejected in production. |

### Feature flags

| Variable                | Default | Controls                                                                                              |
| ----------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `FEATURE_ORGANIZATIONS` | `true`  | Multiple organizations, invitations and member management. When `false`, each user has one workspace. |
| `FEATURE_API_KEYS`      | `true`  | API keys and `/api/v1`.                                                                               |
| `FEATURE_BILLING`       | `true`  | Billing page and plan limits (limits are not enforced when off).                                      |
| `FEATURE_NOTIFICATIONS` | `true`  | In-app notifications and preferences.                                                                 |

Accepted boolean values: `true/false`, `1/0`, `yes/no`, `on/off`.

### Server (adapter-node)

These are read by the Node adapter, not by `loadConfig()`:

| Variable          | Description                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `PORT` / `HOST`   | Where `node build` listens (default `3000` / `0.0.0.0`).                                                                       |
| `ORIGIN`          | The public origin (same as `APP_URL`), needed so SvelteKit knows the request URL behind a proxy.                               |
| `ADDRESS_HEADER`  | Header containing the client IP behind a proxy (e.g. `X-Forwarded-For`). Needed for IP-based rate limits and session metadata. |
| `XFF_DEPTH`       | Number of trusted proxies when using `X-Forwarded-For`.                                                                        |
| `BODY_SIZE_LIMIT` | Maximum request body. The default (512 KB) is below the 1 MB avatar limit — set `2M`.                                          |

See the [adapter-node documentation](https://svelte.dev/docs/kit/adapter-node) for all options.

## Adding a variable

1. Add it to `envSchema` in `src/lib/server/config/index.ts` and map it into the `AppConfig` type.
2. Add cross-field rules (e.g. "required in production") in `loadConfig()`.
3. Document it in `.env.example` and in this file.
4. Read it through `useServices().config`, never `process.env`.
