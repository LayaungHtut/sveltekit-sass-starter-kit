# YOUTHs branding migration

**Audience:** YOUTHs leadership and the team maintaining SaaSForge. **Seller-only — not shipped to buyers** (excluded in `scripts/release.ts`). Date: 2026-09-27. Base version: 1.0.1. Changes are listed under `[Unreleased]` in `CHANGELOG.md`; no version was bumped and no release archive was rebuilt.

This report lists implementation changes only. It makes no claims about sales, adoption or business outcomes.

## Changed

### Identity

- The product is presented as **SaaSForge by YOUTHs**. "SaaSForge" remains the product name everywhere; YOUTHs is credited as the owner and publisher ("Created by YOUTHs", "Built by YOUTHs", "An official YOUTHs product", "Part of the YOUTHs technology ecosystem").
- The organization's official name is written as in the YOUTHs knowledge base: **Youth Opportunities United Through Human Skills** (capital "S" in "Skills").
- Positioning statement used in metadata, README, landing page and docs: _SaaSForge by YOUTHs helps developers launch production-ready SaaS applications faster by providing authentication, organizations, permissions, APIs, testing infrastructure and professional architecture out of the box._

### Centralized brand configuration

`src/lib/config/brand.ts` is now the single source for:

| Field                              | Value                                                                        |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| `organization.name` / `fullName`   | YOUTHs / Youth Opportunities United Through Human Skills                     |
| `organization.slogan`              | Unite • Inspire • Impact                                                     |
| `organization.about`               | About-section text                                                           |
| `organization.url`                 | https://github.com/YOUTHsOrg                                                 |
| `organization.logo`                | `/brand/youths-mark-192.png`                                                 |
| `brand.name` / `fullName`          | SaaSForge / SaaSForge by YOUTHs (derived from the owner)                     |
| `brand.tagline`, `description`     | Production-ready SaaS infrastructure for SvelteKit. / positioning statement  |
| `brand.copyrightHolder`, `license` | YOUTHs / MIT License                                                         |
| `brand.colors`                     | Email primary color and browser theme colors                                 |
| `brand.social`                     | GitHub set; LinkedIn, Facebook, X are `null` placeholders (hidden until set) |
| `brand.supportEmail`               | Still `support@example.com` (placeholder)                                    |

All owner attribution in the UI reads from this file. Setting `owner` to `null` removes every "by YOUTHs" line, the About section and the owner FAQ entry, so buyers can rebrand without hunting through components. The landing-page copy that mentions the owner (`marketing.ts`) is built from these values. `brand.twitterHandle` was replaced by `brand.social.x`.

### Website

- **Header:** logo lockup "SaaSForge _by YOUTHs_"; new "About" navigation link.
- **Hero:** "Build your SaaS without rebuilding the foundation." with a subtitle based on the positioning statement. The eyebrow stays "SvelteKit SaaS starter kit" so the owner is not repeated three times in the first screen.
- **About YOUTHs section** (`/#about`): YOUTHs logo, "Built by YOUTHs", the About text, the expanded name and slogan, a GitHub link, and three cards: "An official YOUTHs product", "Part of the YOUTHs technology ecosystem", "Honest by default".
- **FAQ:** new "Who is behind SaaSForge?" entry; the license answer reads from `brand.license`.
- **Pricing:** "This section is a placeholder" replaced by "Pricing for SaaSForge has not been announced yet. This is what a license includes today." Price remains "to be announced".
- **Footer:** "Created by YOUTHs. Part of the YOUTHs technology ecosystem." with the YOUTHs mark, a YOUTHs column (About, GitHub), "© 2026 YOUTHs. SaaSForge is released under the MIT License." and "SaaSForge by YOUTHs".

### Application UI

| Area                    | Change                                                                                                |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| Metadata (`Seo.svelte`) | Default title "SaaSForge by YOUTHs — …", `og:site_name` = full name, `<meta name="author">` = YOUTHs  |
| Root layout             | `<meta name="theme-color">` for light and dark                                                        |
| Docs                    | "SaaSForge by YOUTHs" above the docs index and every docs page title                                  |
| Error pages             | "SaaSForge by YOUTHs" below the actions                                                               |
| Sign-in / sign-up       | Footer: "© 2026 YOUTHs · SaaSForge by YOUTHs"                                                         |
| Emails                  | Footer line and plain-text signature use the full name; button/link color from `brand.colors.primary` |
| App shell (`/app`)      | Unchanged: product name only. The owner is not repeated inside the product.                           |
| Generated text          | Server start log and default `EMAIL_FROM` use `brand.name`; `npm run doctor` prints the full name     |

### Visual assets

- **YOUTHs logo:** the supplied transparent PNG was cropped and exported to `static/brand/youths-mark-{64,192,512}.png`. `OrganizationMark.svelte` shows it on a white tile in dark mode, because the logo's navy body is invisible on a dark background.
- **SaaSForge mark and favicon:** same shape, now with an indigo-to-blue gradient (`#4f46e5` → `#1d6fb8`) linking it to the YOUTHs palette. The UI's primary color is unchanged.
- **Screenshots and Open Graph image** regenerated with `npm run screenshots` from the local seeded dev database.

### Documentation, license and metadata

- `LICENSE`: `[COPYRIGHT HOLDER]` replaced by **YOUTHs (Youth Opportunities United Through Human Skills)**. License text unchanged (MIT).
- `package.json`: `description` updated; `author` set to `YOUTHs (https://github.com/YOUTHsOrg)`. `name` stays `saasforge`; `license` stays `MIT`.
- `README.md`: title "SaaSForge by YOUTHs", positioning statement, ownership line, "About YOUTHs" section, copyright in the License section, Brand guide linked.
- New `docs/brand.md` (also served at `/docs/brand`): product identity, the SaaSForge–YOUTHs relationship, naming rules, where the brand appears, assets and colors, and customization for the YOUTHs team and for buyers.
- `docs/customization.md`, `docs/email.md`, `docs/getting-started.md`, `VERSIONING.md`: updated references.
- `COMMERCIALIZATION.md`: rewritten around the YOUTHs ownership structure: product and owner, potential customer segments, what buyers receive, updates and support **policy placeholders**, no pricing.
- `LICENSE_OPTIONS.md`: rewritten for YOUTHs, comparing MIT, a Commercial Source License and dual licensing. No license was changed.
- New `REPOSITORY_STRATEGY.md`: public, private commercial and open-core approaches. No decision was made.
- `POSITIONING.md`: product-and-owner section and owner-related claims to avoid.
- `scripts/release.ts`: `REPOSITORY_STRATEGY.md` and this report are excluded from the buyer archive.

## Files modified

**Source code**

- `src/lib/config/brand.ts` (restructured)
- `src/lib/config/marketing.ts`
- `src/lib/components/brand/Logo.svelte`
- `src/lib/components/brand/OrganizationMark.svelte` (new)
- `src/lib/components/Seo.svelte`
- `src/lib/docs/index.ts`
- `src/lib/server/email/templates.ts`
- `src/lib/server/config/index.ts`
- `src/lib/server/runtime.ts`
- `src/routes/+layout.svelte`
- `src/routes/+error.svelte`
- `src/routes/(auth)/+layout.svelte`
- `src/routes/(marketing)/+layout.svelte`
- `src/routes/(marketing)/+page.svelte`
- `src/routes/(marketing)/docs/+page.svelte`
- `src/routes/(marketing)/docs/[slug]/+page.svelte`
- `scripts/doctor.ts`
- `scripts/release.ts`

**Assets**

- `static/brand/youths-mark-64.png`, `youths-mark-192.png`, `youths-mark-512.png` (new)
- `static/favicon.svg`
- `static/og-image.png`, `static/screenshots/*.png` (regenerated)

**Documentation and metadata**

- `LICENSE`, `package.json`, `README.md`, `CHANGELOG.md`, `VERSIONING.md`
- `docs/brand.md` (new), `docs/customization.md`, `docs/email.md`, `docs/getting-started.md`
- `COMMERCIALIZATION.md`, `LICENSE_OPTIONS.md`, `POSITIONING.md`
- `REPOSITORY_STRATEGY.md` (new), `YOUTHS_BRANDING_MIGRATION.md` (new, this file)

**Deliberately not changed:** `SECURITY_AUDIT.md`, `FINAL_AUDIT.md`, `FINAL_COMMERCIAL_READINESS.md`, `COMMERCIAL_GAP_ANALYSIS.md` and `IMPLEMENTATION_PLAN.md` are dated records of earlier reviews. Some still mention `[COPYRIGHT HOLDER]` as it stood then. `THIRD_PARTY_LICENSES.md` is generated by `npm run licenses`. The existing `release/` archives (v1.0.0, v1.0.1) were not rebuilt.

## Ownership

- **Owner and publisher:** YOUTHs, named in `LICENSE`, `package.json` (`author`), the site footer, the About section, docs headers, emails and metadata.
- **Legal status:** YOUTHs is used as the organization name only. No registered company, legal-entity suffix, partnership, sponsor, customer or revenue is claimed anywhere.
- **Relationship:** SaaSForge is the product and YOUTHs the organization behind it. The product name is never replaced by the organization's name.
- **Restraint:** attribution appears where people look for "who made this" (marketing header and footer, About, docs, errors, emails, metadata), not inside the product's app screens.
- **Facts used:** the organization's name, expanded name, slogan and GitHub organization come from the YOUTHs knowledge base. The About text follows the description provided for this migration. Nothing else about YOUTHs (people, projects, numbers) was added.

## License status

- **Current license:** MIT, "Copyright (c) 2026 YOUTHs (Youth Opportunities United Through Human Skills)". The license text itself was not changed.
- **Implication:** buyers may use, modify, redistribute and resell SaaSForge, including the kit itself, as long as the copyright notice stays. SaaS companies can use it with no source-disclosure duty. MIT does not prevent a buyer from publishing the code.
- The long form of the owner's name is used in `LICENSE` so the holder is unambiguous; the UI uses the short form "YOUTHs".
- Options for future versions are analysed in `LICENSE_OPTIONS.md`; a license change would apply to new versions only.

## Remaining decisions (require humans)

1. **Seller of record and rights ownership.** Who legally sells SaaSForge and receives payments, whether YOUTHs can hold copyright where it operates, and whether contributors' rights need to be assigned first. Take this to a qualified adviser.
2. **License model:** MIT, Commercial Source License or dual license (`LICENSE_OPTIONS.md`).
3. **Repository strategy:** public, private commercial or open-core (`REPOSITORY_STRATEGY.md`).
4. **Pricing** (none set), including whether there is a student or education offer.
5. **Updates policy and support policy** (placeholders in `COMMERCIALIZATION.md`).
6. **Official contact and profiles:** replace `support@example.com` in `brand.ts` with a monitored address; add the official LinkedIn, Facebook and X URLs (currently `null`, so hidden); decide whether the site should link to a YOUTHs website once one exists.
7. **Names and logos:** whether a trademark notice or policy for "YOUTHs" and "SaaSForge" is needed (`docs/brand.md` asks builders not to present their products as YOUTHs products, but that is a request, not a legal term).
8. **Revenue sharing** with members who build and support SaaSForge, if any, in line with "Fair Contribution, Fair Reward".
9. **Release:** decide the version for these changes (they are additive plus one renamed config field, which suits a minor release), then run the distribution checklist in `COMMERCIALIZATION.md`.

## Brand quality check

The product was reviewed in the browser (light, dark and mobile) against three questions: does it look like a real technology organization's product, a professional developer-tools product, and a youth innovation organization's work?

Fixed during the review:

- The first screen showed "SaaSForge by YOUTHs" twice (header and hero eyebrow); the eyebrow now states the category instead.
- The YOUTHs mark rendered as an empty white tile in dark mode; its padding is now fixed.
- The pricing section said "This section is a placeholder", which reads as unfinished; it now states plainly that pricing has not been announced.
- Email button colors were hardcoded separately from the brand; they now come from `brand.ts`.

Still worth attention:

- `support@example.com` and the empty social links are visible signs of an unfinished setup until they are filled in (decision 6).
- The dev seed data's activity feed, shown in the screenshots, contains API-test entries ("Project deleted · Renamed"). This was already in the v1.0.1 screenshots. Resetting the dev database (`npm run db:reset`) before `npm run screenshots` would give cleaner marketing images; it was not done here because it wipes the local database.
- There is no dedicated YOUTHs website to link to; the About section links to GitHub.

## Commercial readiness impact

What the implementation changes:

- **Clear ownership.** The product now names who stands behind it, in the license, package metadata, site, docs and emails, instead of a `[COPYRIGHT HOLDER]` placeholder and "The SaaSForge authors". A buyer can see who they would be dealing with.
- **Rebrandability for buyers.** One config file controls both the product and owner identity, and one switch removes owner attribution. That matters for a starter kit, whose buyers ship their own brands.
- **Consistency.** Titles, Open Graph data, emails and footers are generated from the same values, so they cannot drift apart.
- **Seller documentation.** Customer segments, what is delivered, and the open policy, license and repository questions are written down for leadership.

What it does not change:

- No license, pricing, support, updates or seller-of-record decision was made; these remain the blockers to selling (see Remaining decisions).
- No features, tests or security properties changed; branding does not change the technical value of the kit.

## Verification

Run after the changes:

- `npm run check`: 0 errors, 0 warnings.
- `npm run lint` (Prettier + ESLint): clean.
- Unit tests: 90 passed. Integration tests: 106 passed. The full parallel run hit out-of-memory crashes in PGlite worker processes on this machine (about 5 GB free RAM), so the integration suite was re-run with `--maxWorkers=2`, where all tests passed. No test assertion failed.
- `npm run build`: succeeds, including prerendering `/docs/brand`.
- `npm run test:e2e`: 25 passed, including automated accessibility checks (axe-core) on the landing page and docs in light and dark mode.
