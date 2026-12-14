# Deployment

SaaSForge builds to a standard Node.js server (`@sveltejs/adapter-node`). It runs anywhere Node 22+ runs next to a PostgreSQL database: a VPS, a container platform (Fly.io, Render, Railway, Google Cloud Run, AWS ECS…), or Kubernetes.

> Verified locally: `node build` and the included Docker images against PostgreSQL 17. Platform-specific setups (Fly.io, Render, Kubernetes, …) have not been tested by the authors — follow your platform's documentation for secrets, volumes and health checks.

## 1. Provision

- **PostgreSQL 14+** — managed (Neon, Supabase, RDS, Cloud SQL, …) or self-hosted. Enable TLS and automated backups.
- **An email provider** — Resend or Postmark, with a verified sending domain.
- **Optional:** Stripe (see [Billing](./billing.md)); a persistent disk for avatars if you keep `STORAGE_PROVIDER=local`.

## 2. Configure

Minimum production environment:

```sh
APP_ENV=production
APP_URL=https://app.example.com
ORIGIN=https://app.example.com
DATABASE_URL=postgres://user:password@host:5432/dbname?sslmode=require
EMAIL_PROVIDER=resend
RESEND_API_KEY=re_…
EMAIL_FROM="Your App <no-reply@example.com>"
BODY_SIZE_LIMIT=2M
# Behind a proxy / load balancer:
ADDRESS_HEADER=X-Forwarded-For
XFF_DEPTH=1
```

Everything else has production-safe defaults (`RATE_LIMIT_STORE=postgres`, no auto-migrations, billing off). See [Configuration](./configuration.md). The app refuses to start with an insecure production configuration and lists what to fix; `npm run doctor` shows the same checks. It also logs a warning at startup when `ORIGIN` is missing or differs from `APP_URL` (the usual cause of "403 Cross-site POST form submissions are forbidden" behind a proxy), and when a built server runs with `APP_ENV` other than `production`.

Optional: on servers with more than four CPU cores, set `UV_THREADPOOL_SIZE` (for example `8`) so more password hashes can run in parallel during sign-in peaks — see [Security](./security.md#password-hashing-under-load).

## 3. Build and release

```sh
npm ci
npm run build          # outputs ./build
npm run db:migrate     # release step: apply migrations before starting the new version
node build             # start (PORT defaults to 3000)
```

`npm start` runs `node --env-file-if-exists=.env build` if you prefer a `.env` file on the server.

Health check: `GET /api/health` returns `200 {"status":"ok"}` when the database answers, `503` otherwise.

### Docker

The repository includes a `Dockerfile` (verified: builds, migrates and serves against PostgreSQL 17, and passes its health check) with two targets:

```sh
# Runtime image: the built app plus the four runtime dependencies.
docker build --build-arg APP_URL=https://app.example.com -t saasforge .

# Tools image: same code with dev tooling, for migrations and maintenance scripts.
docker build --target tools -t saasforge-tools .

docker run --rm --env-file .env.production saasforge-tools                           # npm run db:migrate
docker run --rm --env-file .env.production saasforge-tools npm run maintenance:cleanup
docker run -d -p 3000:3000 --env-file .env.production saasforge
```

`APP_URL` at build time sets canonical URLs in the prerendered marketing pages; at runtime it is read from the environment as usual. The runtime image runs as the unprivileged `node` user and defines a `HEALTHCHECK` on `/api/health`. If you keep `STORAGE_PROVIDER=local`, mount a volume at `STORAGE_LOCAL_DIR`.

## 4. Schedule maintenance

Run daily (cron, a platform scheduler, or a scheduled CI job):

```sh
npm run maintenance:cleanup
```

It removes expired sessions, tokens, invitations, old read notifications and rate-limit rows.

## Scaling notes

- The app is stateless except for file uploads with `STORAGE_PROVIDER=local`. For several instances, use shared storage (implement an object-store `StorageProvider`) or disable uploads.
- Use `RATE_LIMIT_STORE=postgres` (the production default) so limits are shared between instances.
- Size `DATABASE_POOL_MAX` so that `instances × pool size` stays below your database's connection limit. Behind PgBouncer in transaction mode, disable prepared statements by passing `prepare: false` to the postgres.js client in `src/lib/server/db/index.ts`.

## Other adapters

To deploy to Vercel, Netlify or Cloudflare, swap the adapter in `vite.config.ts`. Things to adjust:

- PGlite does not work there — use a PostgreSQL server (with a serverless-friendly driver or pooler).
- Local file storage does not persist — implement an object-store `StorageProvider` or set `STORAGE_PROVIDER=none`.
- `node:crypto` scrypt is required for password hashing (available on Vercel/Netlify Node runtimes; on Cloudflare Workers you need the Node compatibility flag or a different hash implementation).

These targets are not tested with this release.

## Serving the marketing site separately

The landing page and `/docs` are prerendered to `build/prerendered`. If you host them on a CDN, set security headers there (`X-Frame-Options`, `Strict-Transport-Security`), since the CSP `<meta>` tag cannot express `frame-ancestors`.

## Pre-launch checklist

- [ ] Production configuration passes (`npm run doctor`).
- [ ] Migrations applied; backups configured and restored once as a test.
- [ ] A real password-reset email arrives.
- [ ] Stripe test-mode checklist completed (if billing is enabled).
- [ ] Error monitoring connected (for example Sentry in `handleError`).
- [ ] Legal pages (terms, privacy) added.
- [ ] Seed data **not** loaded (seeding refuses to run in production).
- [ ] Items in [Security → What you must do for production](./security.md#what-you-must-do-for-production) reviewed.
