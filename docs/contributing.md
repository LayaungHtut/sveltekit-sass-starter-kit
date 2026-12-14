# Contributing and conventions

These conventions keep the codebase consistent. Adopt them for your own team, or change them — they are not enforced by magic, only by review and the checks below.

## Before you push

```sh
npm run verify   # check + lint + unit/integration tests + build
npm run test:e2e # for UI changes
```

CI runs the same commands.

## Code conventions

- **TypeScript strict**, no `any`. Prefer types inferred from Drizzle (`typeof table.$inferSelect`) and Zod (`z.infer`).
- **Svelte 5 runes** only (`$state`, `$derived`, `$props`). Avoid `$effect` except for syncing with browser APIs.
- **Links** go through `resolve()` from `$app/paths` (ESLint enforces it). Route IDs with parameters are type-checked: `resolve('/app/[org]/projects', { org })`.
- **Business logic lives in services**, not in routes or components. Routes: guard → parse → call service → respond.
- **Guards in every entry point** — loads, actions and endpoints. Never rely on a layout for protection.
- **Tenant scoping**: every query on a tenant-owned table filters by an organization id obtained from `requireOrgContext()` or the API key.
- **Errors**: throw `AppError` subclasses with user-facing messages; let unexpected errors propagate to `handleError`.
- **Audit** security-relevant and destructive actions in the same transaction as the change. Add new actions to `src/lib/config/audit.ts`.
- **Configuration** only through `useServices().config`; never read `process.env` elsewhere.
- **Accessibility**: labels for every control (`TextField`/`FormField` do it for you), `aria-*` only where native semantics are not enough, visible focus, keyboard-operable menus and dialogs.
- **Copy**: plain, honest, specific. Never claim something happened (email sent, payment succeeded) unless the system confirmed it.
- **Comments** explain _why_, not _what_.

## Database changes

1. Edit the schema in `src/lib/server/db/schema/`.
2. `npm run db:generate -- --name short_description`.
3. Review the generated SQL (add an index for every new foreign key with an `ON DELETE` action — see [Database](./database.md#deletion-behavior)); commit it together with `drizzle/meta`.
4. `npm run db:migrate`.

Never edit a migration that has been released; add a new one.

## Commit and release

- Keep `CHANGELOG.md` up to date under "Unreleased".
- Versioning follows `VERSIONING.md` (semantic versioning, with the database schema and the public API as part of the contract).
- `npm run release` produces a reproducible distribution archive (the same sources give the same SHA-256); the release checklist is in `VERSIONING.md`.

## Project structure

See [Architecture](./architecture.md#directory-layout).
