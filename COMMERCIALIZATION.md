# Commercialization

**Audience:** YOUTHs leadership and whoever prepares SaaSForge for sale. **Seller-only — not shipped to buyers** (excluded in `scripts/release.ts`). Items marked **[decide]** are business decisions that have not been made. Nothing here is legal or tax advice.

## Product and owner

| Item            | Value                                                                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product         | **SaaSForge by YOUTHs**                                                                                                                                                                                                   |
| Owner           | **YOUTHs** (Youth Opportunities United Through Human Skills)                                                                                                                                                              |
| What it is      | A SvelteKit SaaS starter kit delivered as source code: authentication, organizations, permissions, APIs, billing and email adapters, testing infrastructure and documentation.                                            |
| Positioning     | SaaSForge by YOUTHs helps developers launch production-ready SaaS applications faster by providing authentication, organizations, permissions, APIs, testing infrastructure and professional architecture out of the box. |
| Current version | See `package.json` and `CHANGELOG.md`.                                                                                                                                                                                    |
| License         | MIT, copyright YOUTHs. See [License](#license).                                                                                                                                                                           |

**Legal status of the owner.** The project uses "YOUTHs" as the owner and organization name. No registered legal entity is documented, and none is claimed anywhere in the product. **[decide]** Before taking payments, YOUTHs leadership needs to decide who sells the product and receives the money (the seller of record on invoices and payment-provider accounts), and whether the rights in the code need to be formally assigned to that seller. Discuss this with a qualified adviser.

## Potential customers

Descriptions of who the product is designed for, not of existing customers. There are no customers yet.

| Segment            | Why SaaSForge fits                                                                                                                                                  | What they will check before buying                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Indie hackers      | One person cannot afford months on sign-up, teams, billing and API plumbing before the first customer. Runs locally with three commands and no accounts.            | Setup time, documentation quality, whether billing works with their Stripe account. |
| Startups           | Multi-tenant organizations, roles, audit log and tested tenant isolation are what B2B customers ask about early. Plain PostgreSQL, no backend-as-a-service lock-in. | Security posture (`SECURITY_AUDIT.md`), test coverage, license terms, upgrade path. |
| Developers         | Readable, documented code with a module pattern to copy; a reference for how SvelteKit apps handle auth, guards and services.                                       | Code quality, stack versions, how much they would have to rewrite.                  |
| Software agencies  | One base for several client SaaS projects, with a documented customization and upgrade workflow.                                                                    | Whether the license covers client work and multiple projects **[decide]**.          |
| Student developers | A realistic, production-style codebase to learn from and build portfolio projects on — close to the YOUTHs mission.                                                 | Price and access **[decide]** — e.g. whether a student or education offer exists.   |

## What buyers receive

A ZIP archive produced by `npm run release` (`release/saasforge-v<version>.zip` plus a `.sha256` checksum) containing:

- **Source code:** the complete SvelteKit application, scripts, tests, SQL migrations and seed script.
- **Documentation:** `README.md`, the `docs/` guides (also served at `/docs` in the app), `BILLING.md`, `SECURITY_AUDIT.md`, `VERSIONING.md`, `CHANGELOG.md`, `THIRD_PARTY_LICENSES.md`.
- **Configuration templates:** `.env.example`, `docker-compose.yml`, `Dockerfile`, CI workflow.
- **License:** `LICENSE` (MIT, copyright YOUTHs).
- **Brand assets:** real screenshots, the Open Graph image, the SaaSForge mark and the YOUTHs logo (`static/brand/`). `docs/brand.md` tells buyers how to replace them with their own.

Not included: `node_modules` (installed from npm), local databases, `.env` files, build output, test artifacts, editor/AI-assistant configuration (`.claude/`, `.cursor/`, `AGENTS.md`, …) and the **seller-only documents**: this file, `LICENSE_OPTIONS.md`, `REPOSITORY_STRATEGY.md`, `POSITIONING.md`, `COMMERCIAL_GAP_ANALYSIS.md`, `YOUTHS_BRANDING_MIGRATION.md`, `FINAL_AUDIT.md`, `FINAL_COMMERCIAL_READINESS.md`, `IMPLEMENTATION_PLAN.md`. The exclusion list is in `scripts/release.ts`.

### Updates policy — placeholder

**[decide]** To be defined by YOUTHs before selling. Questions to answer:

- How long does a purchase include updates (a fixed period, the current major version, lifetime)?
- How are updates delivered (new release archive by email, access to a private repository, a download page)?
- How long does a major version receive security fixes after the next major is released?
- Where are security fixes announced?

What already exists to support any policy: semantic versioning with the database schema, configuration and `/api/v1` as the contract (`VERSIONING.md`), a changelog entry with required actions for every release, and an upgrade guide for customized copies (`docs/upgrading.md`).

### Support policy — placeholder

**[decide]** To be defined by YOUTHs before selling. Questions to answer:

- Channel: email, an issue tracker, a community forum?
- Scope: bugs in the kit and setup questions (typically in scope) vs. custom development, hosting and the buyer's own code (typically out of scope).
- Response-time target, if any — only promise what the team can keep with its current capacity.
- Refund policy.
- Who on the YOUTHs team is responsible for support, and how members' contributions to support are recognized.

Do not promise uptime, response times or security guarantees that cannot be kept. `brand.supportEmail` is still `support@example.com` and must be replaced with a monitored inbox.

## Pricing

**[decide]** No pricing has been set. The landing page says "Pricing for SaaSForge has not been announced yet" and shows "Price to be announced". When decided, update the pricing section in `src/routes/(marketing)/+page.svelte`.

## Installation

```sh
npm install
npm run setup
npm run dev
```

Details: `docs/getting-started.md`. Requirements: Node.js 22.12+; optional Docker for a local PostgreSQL server.

## Supported stack

| Component                 | Version at release                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------- |
| Node.js                   | 22.12+ (tested on 24.19)                                                           |
| SvelteKit / Svelte        | 2.70 / 5.57                                                                        |
| TypeScript                | 6.0                                                                                |
| Vite / Tailwind CSS       | 8.3 / 4.3                                                                          |
| Drizzle ORM / drizzle-kit | 0.45 / 0.31                                                                        |
| PostgreSQL                | 14+ (tested on 17 and PGlite 0.5)                                                  |
| Browsers                  | Current Chrome, Edge, Firefox, Safari (uses native `<dialog>` and the Popover API) |

Automated tests run in Chromium; other browsers were not tested automatically.

## Customization

Branding (product name, owner attribution, social links), colors, plans, feature flags, roles and navigation are each configured in one file — see `docs/customization.md` and `docs/brand.md`. New features follow the Projects module pattern (`docs/projects-module.md`).

## Limitations to disclose

- No OAuth/social sign-in, MFA, S3 storage driver, job queue, real-time push, i18n or legal pages.
- Stripe Checkout/Portal calls and Resend/Postmark delivery are implemented against documented APIs but were not exercised with real accounts; buyers must run the checklists in `BILLING.md` and `docs/email.md`.
- PGlite is for development and tests; production requires PostgreSQL.
- Not a certification of security or compliance (see `SECURITY_AUDIT.md`).

## Third-party dependencies

Four runtime dependencies (`drizzle-orm`, `postgres`, `@electric-sql/pglite`, `zod`) plus build and test tooling. All runtime dependencies use permissive licenses (MIT, Apache-2.0, Unlicense). The non-permissive licenses in the tree are MPL-2.0 for build and test tools (`lightningcss`, `axe-core`, `@axe-core/playwright`) that are not bundled into the app. Full list: `THIRD_PARTY_LICENSES.md`.

## License

The code is under the **MIT License**, copyright "YOUTHs (Youth Opportunities United Through Human Skills)". MIT allows buyers to use, modify, redistribute and resell the code, including the kit itself. If YOUTHs wants to restrict redistribution of the kit (common for paid kits), a different license is needed for future versions — see `LICENSE_OPTIONS.md` and `REPOSITORY_STRATEGY.md`, and obtain legal advice before changing it. **The license has not been changed.**

## Distribution checklist

- [ ] Seller of record decided (see [Product and owner](#product-and-owner)).
- [ ] License model decided (`LICENSE_OPTIONS.md`); `LICENSE`, `package.json`, README and the landing-page FAQ agree.
- [ ] Updates and support policies written and linked from the landing page.
- [ ] `brand.supportEmail` and social links in `src/lib/config/brand.ts` set to official, monitored addresses.
- [ ] `npm run verify` and `npm run test:e2e` pass.
- [ ] `npm run licenses` regenerated; review new licenses.
- [ ] `npm audit` reviewed; findings recorded in `SECURITY_AUDIT.md`.
- [ ] Version bumped, `CHANGELOG.md` updated.
- [ ] Copyright holder consistent in `LICENSE`, `brand.copyrightHolder` and `package.json` (`author`).
- [ ] `npm run screenshots` re-run if the UI changed.
- [ ] `npm run release`; inspect `release/*.files.txt`; extract into an empty folder and run `npm ci && npm run setup && npm test`; publish the ZIP and its checksum.
