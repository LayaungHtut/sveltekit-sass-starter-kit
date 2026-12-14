# Getting started

Welcome to SaaSForge by YOUTHs. From a fresh download to a running app with demo data takes three commands. You do not need Docker, a database server, or any third-party account.

## Requirements

- **Node.js 22.12 or newer** (`node --version`). Node 24 is recommended.
- npm (bundled with Node). pnpm and yarn also work; the scripts are plain `package.json` scripts.
- About 500 MB of disk space for dependencies and the Playwright browser (the browser is only needed for end-to-end tests).

## Install and run

Extract the archive (for example `saasforge-v1.0.1.zip`) and open a terminal in the extracted `saasforge-v1.0.1` folder — the one that contains `package.json`. If you use git, commit this untouched copy first (see [Upgrading](./upgrading.md) for why).

```sh
npm install
npm run setup
npm run dev
```

Recent npm versions may print `install scripts blocked` warnings for `esbuild` during `npm install`. They are expected and harmless: esbuild ships its binary as a platform package, and everything (dev server, build, tests) works without running those scripts.

`npm run setup`:

1. copies `.env.example` to `.env` (only if `.env` does not exist),
2. validates the configuration and prints any problem with a fix,
3. applies the database migrations,
4. seeds clearly labelled **development data** (only if the database is empty).

Open [http://localhost:5173](http://localhost:5173) and sign in with one of the seeded accounts. The password for all of them is `saasforge-demo-2026`; the sign-in page lists them while you run `npm run dev`.

| Account              | What it shows                                                            |
| -------------------- | ------------------------------------------------------------------------ |
| `avery@example.com`  | Owner of **Acme Labs** (Pro plan, granted manually), member of Riverbend |
| `jordan@example.com` | Admin in Acme Labs                                                       |
| `sam@example.com`    | Member in Acme Labs — useful to see permission checks                    |
| `morgan@example.com` | Owner of **Riverbend Studio** (Free plan)                                |

The seed also prints an API key for Acme Labs so you can try the [REST API](./api.md) straight away.

> These people and organizations are fictional and use the reserved `example.com` domain. Because they share a published password, seeding refuses to run in production or against a database that is not on this machine (unless you pass `--allow-remote`), and `npm run setup` skips it in those cases.

## Where things go locally

Everything the app writes locally lives in `.data/` (git-ignored):

| Path            | Contents                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `.data/db`      | The PGlite database — real PostgreSQL, compiled to WebAssembly                                                                |
| `.data/mailbox` | Emails the app "sent", as JSON files. Read them at [/dev/mailbox](http://localhost:5173/dev/mailbox) while `npm run dev` runs |
| `.data/uploads` | Uploaded avatars                                                                                                              |

To start over: `npm run db:reset` (asks for confirmation, then drops all tables, migrates and re-seeds).

## Try the main flows

- **Sign up** as a new user at `/register` — you are guided through creating a workspace, your profile and a first project.
- **Verify your email** with the link in the dev mailbox.
- **Reset a password** from `/forgot-password`; the link arrives in the dev mailbox.
- Press **Ctrl + K** (⌘ K on macOS) anywhere in the app for the command palette.
- As Avery, **invite** someone from _Members_, create an **API key** in _Settings → API keys_, and look at the **audit log**.
- Sign in as Sam to see what a regular member can and cannot do.

## Useful scripts

| Script                            | What it does                                                       |
| --------------------------------- | ------------------------------------------------------------------ |
| `npm run dev`                     | Development server with hot reload                                 |
| `npm run check`                   | Type-check Svelte and TypeScript                                   |
| `npm run lint` / `npm run format` | Prettier + ESLint / auto-format                                    |
| `npm test`                        | Unit and integration tests                                         |
| `npm run test:e2e`                | Builds the app and runs the Playwright suite against it            |
| `npm run doctor`                  | Diagnoses configuration and database problems                      |
| `npm run db:migrate`              | Applies pending migrations                                         |
| `npm run db:generate`             | Creates a migration after you change the schema                    |
| `npm run db:seed` / `db:reset`    | Seeds development data / resets the database                       |
| `npm run db:studio`               | Opens Drizzle Studio (stop the dev server first when using PGlite) |
| `npm run db:up` / `db:down`       | Starts/stops the optional PostgreSQL container                     |
| `npm run billing:set-plan`        | Grants a plan to an organization without a payment provider        |
| `npm run maintenance:cleanup`     | Deletes expired sessions, tokens and rate-limit rows               |
| `npm run screenshots`             | Captures fresh screenshots of the running app                      |
| `npm run licenses`                | Regenerates `THIRD_PARTY_LICENSES.md`                              |
| `npm run release`                 | Builds a clean distribution archive in `release/`                  |
| `npm run verify`                  | check + lint + tests + build (what CI runs)                        |

## Using PostgreSQL instead of PGlite

PGlite is a single-process database: while `npm run dev` runs, scripts such as `db:seed` or `db:studio` cannot open it (you get a clear error). If you want both at once, or want to develop against the same server as production:

```sh
npm run db:up    # starts PostgreSQL 17 in Docker on 127.0.0.1:5432
```

Then set in `.env`:

```sh
DATABASE_URL=postgres://saasforge:saasforge@localhost:5432/saasforge
```

and run `npm run db:migrate && npm run db:seed`. See [Database](./database.md).

## Next steps

- [Architecture](./architecture.md) — how the pieces fit together.
- [Customization](./customization.md) — rename the product, change colors and plans.
- [Projects module](./projects-module.md) — the template for adding your own features.
- [Deployment](./deployment.md) — going to production.
