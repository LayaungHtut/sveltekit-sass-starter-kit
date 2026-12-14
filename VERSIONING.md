# Versioning

SaaSForge by YOUTHs follows [Semantic Versioning 2.0](https://semver.org): `MAJOR.MINOR.PATCH`.

Because buyers **fork and modify** a starter kit rather than install it as a dependency, "breaking" is defined by how hard it is to bring an update into a customized copy.

| Change    | Version bump | Examples                                                                                                                                                                                                                                  |
| --------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Patch** | `1.0.x`      | Bug and security fixes, documentation, dependency updates without API changes. No migrations, or only additive ones.                                                                                                                      |
| **Minor** | `1.x.0`      | New features, new optional configuration, new additive migrations, new API endpoints or response fields. Existing behavior keeps working.                                                                                                 |
| **Major** | `x.0.0`      | Removed or renamed configuration, non-additive migrations, changed service signatures in core modules, breaking `/api/v1` changes (which go into a new `/api/v2` instead whenever possible), framework major upgrades (e.g. SvelteKit 3). |

## What counts as the public contract

- Environment variables and their meaning (`.env.example`, `docs/configuration.md`).
- The database schema and migration history in `drizzle/` — migrations are never edited after release.
- `/api/v1` request and response shapes (additive changes only within v1).
- Extension points documented in `docs/` (service container, provider interfaces, permission map, plans, feature flags).

Internal component markup, CSS classes and private helper functions may change in minor releases.

## Upgrading a customized copy

1. Read `CHANGELOG.md` for every version between yours and the target; each entry lists migrations and required actions.
2. Keep the original SaaSForge releases on their own branch and merge each new release into your project — step by step in [docs/upgrading.md](docs/upgrading.md).
3. Run `npm install`, `npm run db:migrate`, `npm run verify` and `npm run test:e2e`.
4. For majors, follow the migration notes in the changelog entry.

Tip: keeping your own code in new files (new services, routes and schema files) and customizing through the documented configuration files keeps merges small.

## Release process

1. Update `CHANGELOG.md` (move "Unreleased" to the new version with a date).
2. Bump `version` in `package.json`.
3. `npm run verify && npm run test:e2e` (and `npm run test:e2e:all` for Firefox and WebKit).
4. `npm run licenses` (refresh `THIRD_PARTY_LICENSES.md`).
5. `npm run release` → `release/saasforge-v<version>.zip` and its SHA-256 checksum. The archive is reproducible: rebuilding the same sources yields the same checksum (timestamps come from the version's `CHANGELOG.md` date or `SOURCE_DATE_EPOCH`).
6. Inspect `release/saasforge-v<version>.files.txt`, then extract the archive into an empty folder and run `npm ci && npm run setup && npm test` as a buyer would.
