# Troubleshooting

Start with `npm run doctor` — it checks Node, configuration, database connectivity and pending migrations, and suggests fixes.

## Installation and startup

**`Invalid configuration: DATABASE_URL is not set`**
Run `npm run setup` (creates `.env` from `.env.example`) or copy the file yourself.

**`Unsupported engine` during `npm install`**
SaaSForge needs Node.js 22.12 or newer. Check with `node --version`.

**The dev server starts but the browser cannot connect**
The dev server listens on `127.0.0.1:5173`. Open `http://127.0.0.1:5173` or `http://localhost:5173`. If you need access from another device or a container, run `npm run dev -- --host 0.0.0.0`. (Some systems resolve `localhost` to IPv6 `::1` while IPv6 loopback is unavailable, which is why the default is the IPv4 address.)

**`The PGlite database at … is already open in another process`**
PGlite is single-process. Stop the dev server before running `db:seed`, `db:reset`, `db:studio` or `db:migrate` — or switch to PostgreSQL (`npm run db:up`) to use both at the same time. If no other process is running, the lock is stale and is replaced automatically on the next start.

**`could not connect to PostgreSQL`**
Is the database running? `npm run db:up` starts the bundled one. Check host, port and credentials in `DATABASE_URL`.

**`N database migration(s) have not been applied`**
Run `npm run db:migrate`. With PGlite in development, restarting `npm run dev` also applies them.

**Pages reload once on the first visit in development**
Vite discovers and optimizes dependencies on first use. It happens once per dependency change.

## Signing in and emails

**I don't receive emails locally**
That is expected: `EMAIL_PROVIDER=mailbox` stores them. Under `npm run dev`, open `/dev/mailbox` (also linked in the sidebar and on the verification banner). A built server (`npm run build && npm start`) never serves that page; read the JSON files in `.data/mailbox` instead.

**"Too many attempts. Please try again in … minutes."**
Rate limits apply in development too. Restart the dev server to clear the in-memory counters, or wait for the window to pass.

**The demo accounts don't work**
Run `npm run db:seed` (or `npm run db:reset`). The password is `saasforge-demo-2026`.

**Signed out right after signing in (production)**
The session cookie is `Secure` in production. Make sure the site is served over HTTPS and that `ORIGIN`/`APP_URL` match the public URL.

**Every request seems to come from the same IP; rate limits trigger for everyone**
Behind a proxy, set `ADDRESS_HEADER` (usually `X-Forwarded-For`) and `XFF_DEPTH` for adapter-node.

## Forms and uploads

**Form posts fail with 403 "Cross-site POST form submissions are forbidden"**
SvelteKit's CSRF protection compares the request `Origin` with the app's origin. Set `ORIGIN` to the public URL (including `https://`) when running behind a proxy.

**Avatar upload fails with 413 in production**
adapter-node limits bodies to 512 KB by default. Set `BODY_SIZE_LIMIT=2M`.

**"Upload a PNG, JPEG, WebP or GIF image"**
The file type is detected from its contents; other formats (including SVG) are rejected on purpose.

## Billing

**"Billing is not configured"**
`BILLING_PROVIDER` is `none`. See [Billing](./billing.md) to connect Stripe, or grant a plan with `npm run billing:set-plan`.

**Checkout succeeded but the plan did not change**
The plan changes only when a signed webhook arrives. Check the webhook endpoint URL, the signing secret (`STRIPE_WEBHOOK_SECRET`), the server logs ("Rejected billing webhook") and Stripe's webhook delivery log. Locally, run `stripe listen --forward-to localhost:5173/api/webhooks/billing`.

**Webhook processed but "price does not map to a plan" in the logs**
Set `STRIPE_PRICE_<PLAN_ID>` to the price id used at checkout.

## Tests

**Playwright: `Executable doesn't exist`**
Run `npm run test:e2e:install` once to download Chromium.

**E2E build fails with `404 /docs/… (linked from …)`**
Prerendering checks every internal link on the landing page and docs. A link points to a page that does not exist — fix the link or add the page.

**Integration tests are slow on the first run**
Each test file starts its own in-memory PostgreSQL. Subsequent runs are faster thanks to caching.
