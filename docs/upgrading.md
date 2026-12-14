# Upgrading

SaaSForge is delivered as source code that you own and change, not as a package you install. Updates are new release archives. This page shows how to bring a new release into a project you have already customized, without losing your changes. The version rules (what patch, minor and major mean for you) are in `VERSIONING.md`.

## One-time setup: keep the original release on its own branch

Do this once, ideally on day one, before you change anything:

```sh
# In your project (already a git repository with your work on `main`):
git switch --orphan saasforge          # an empty branch that will only ever hold original releases
# Extract the release you started from (e.g. saasforge-v1.0.0.zip) and copy its *contents* here,
# then:
git add -A
git commit -m "SaaSForge v1.0.0 (original release)"
git switch main
git merge saasforge --allow-unrelated-histories   # only needed once, if main did not start from it
```

If your `main` branch was created from the same release, git now knows that the two share a starting point, and later merges only contain what changed between releases.

## Applying a new release

1. **Read `CHANGELOG.md`** in the new archive for every version between yours and the new one. Each entry lists database migrations and any action you must take.
2. **Put the new release on the `saasforge` branch:**

   ```sh
   git switch saasforge
   git rm -rq .                       # remove the old release files (your .env and .data are git-ignored)
   # extract the new archive and copy its contents here
   git add -A
   git commit -m "SaaSForge v1.0.1"
   git switch main
   ```

3. **Merge it into your project:**

   ```sh
   git merge saasforge
   ```

   Conflicts appear only where you changed the same lines as the release. Resolve them like any merge; `git diff saasforge~1 saasforge` shows exactly what the release changed.

4. **Install, migrate and verify:**

   ```sh
   npm install
   npm run db:migrate
   npm run verify        # type-check, lint, unit and integration tests, build
   npm run test:e2e
   ```

5. **Deploy** as usual. Run `npm run db:migrate` against production as a release step before the new code starts (see [Deployment](./deployment.md)).

## Keeping merges small

- Put your own code in new files (new services, routes, schema files, components) rather than editing the core ones where you can.
- Customize through the documented configuration files: `src/lib/config/*.ts` (brand, plans, features, navigation), `src/app.css` (colors) and `.env`.
- Never edit a migration that has shipped. Add new migrations for your own schema changes; release migrations are numbered, and yours can follow them (`npm run db:generate`).

## If you did not keep the original release

Create the `saasforge` branch from the release you _started_ from (not the new one), commit it, then follow the steps above. Without the original, git cannot tell your changes from the release's, and every difference becomes a conflict.
