# Customization

Most of what makes the product "yours" lives in a handful of files. You should not have to search the codebase to rename it.

## Name, owner and metadata

`src/lib/config/brand.ts` holds the product name, its owner (the organization credited as "by …"), tagline, description, support email, copyright holder, license name, social links and the colors used outside CSS:

```ts
const productName = 'SaaSForge';
const owner: Organization | null = organization; // set to null to remove owner attribution
const fullName = owner ? `${productName} by ${owner.name}` : productName;

export const brand: Brand = {
	name: productName,
	fullName,
	tagline: 'Production-ready SaaS infrastructure for SvelteKit.',
	description: '…', // meta description and Open Graph
	supportEmail: 'support@example.com',
	copyrightHolder: 'YOUTHs',
	license: 'MIT License',
	organization: owner,
	colors: { primary: '#4f46e5', themeLight: '#fcfcfd', themeDark: '#0f1117' },
	social: { github: '…', linkedin: null, facebook: null, x: null }, // null = hidden
	ogImage: '/og-image.png' // link-preview image in /static
};
```

The name is used in page titles, emails, the logo wordmark and the footer; the owner appears in the marketing header and footer, the landing-page About section, docs headers, error pages and email footers. [Brand](./brand.md) lists every location and explains how to replace the SaaSForge and YOUTHs identity with your own.

Also update:

- `package.json` → `name`, `description`, `author`
- `.env.example` → `EMAIL_FROM`
- `LICENSE` → copyright holder (if you redistribute)
- The API key prefix `sfk_` in `src/lib/server/services/api-keys.ts` (`API_KEY_PREFIX` and `KEY_PATTERN`) if you want keys to carry your product's initials. Changing it invalidates existing keys.

## Logo and favicon

- `src/lib/components/brand/Logo.svelte` — an inline SVG mark plus the wordmark (with an optional "by …" byline). Replace the `<svg>`; keep it `aria-hidden` (the wordmark or the link's `aria-label` provides the accessible name).
- `src/lib/components/brand/OrganizationMark.svelte` — the owner's logo, read from `organization.logo` (files in `static/brand/`).
- `static/favicon.svg` — the browser tab icon.
- `static/og-image.png` — 1200×630 preview image. `npm run screenshots` regenerates it from your landing page.

## Colors, fonts and radii

All components use semantic color tokens defined in `src/app.css`:

```css
:root {
	--primary: oklch(0.51 0.21 277); /* buttons, links, focus accents */
	--primary-hover: oklch(0.46 0.21 277);
	--background: …;
	--foreground: …;
	--surface: …;
	--muted: …;
	--border: …;
}
.dark {
	/* the same tokens for dark mode */
}
```

To re-brand, change `--primary`, `--primary-hover`, `--primary-soft`, `--primary-soft-foreground` and `--ring` in both blocks. Check contrast in both themes (text on `--primary` should stay readable).

Fonts: the default is the platform's system font stack (no web-font download). To use a custom font, add it (for example with `@fontsource-variable/inter`), import it in `src/routes/+layout.svelte`, and change `--font-sans` in `@theme`.

## Landing page copy

`src/lib/config/marketing.ts` holds the hero, problem statement and FAQ; `src/routes/(marketing)/+page.svelte` holds the layout and feature list. Keep claims honest — only describe what your product does and what you have verified.

## Plans and limits

`src/lib/config/plans.ts` defines plans and what they allow:

```ts
pro: {
	id: 'pro',
	name: 'Pro',
	paid: true,
	limits: { projects: 100, members: 50, apiKeys: 20 },
	highlights: ['100 active projects', 'Up to 50 members', '20 API keys']
}
```

`null` means unlimited. Paid plans need a `STRIPE_PRICE_<ID>` variable when Stripe is enabled. To limit a new resource, add a key to `PlanLimits` and call `assertWithinLimit()` in the service that creates it (see how `createProject` does it). See [Billing](./billing.md).

## Feature flags

`src/lib/config/features.ts` declares the flags and their defaults; environment variables (`FEATURE_API_KEYS=false`) override them. To add a flag:

1. Add it to `FEATURE_FLAGS` with a default and description.
2. Guard server entry points with `requireFeature('yourFlag')`.
3. Hide navigation with `features.yourFlag` (available in the app layout data).

To move to a hosted flag service later, replace `resolveFeatureFlags()` in `src/lib/server/config/index.ts`; call sites stay the same.

## Roles and permissions

See [Authorization](./authorization.md) — a new permission is one entry in `src/lib/authz/permissions.ts`.

## Navigation

The sidebar, mobile menu and command palette all read `src/lib/components/app/navigation.ts`. Add an item there and it shows up everywhere, filtered by permissions and feature flags.

## Adding your own feature

Follow the [Projects module](./projects-module.md) guide: schema → migration → service → validation → routes → tests.

## Search

Project and member search uses `ILIKE` with escaped wildcards (`src/lib/server/services/search.ts`, `projects.ts`). That is fine for thousands of rows per organization. For larger datasets add a `pg_trgm` GIN index or PostgreSQL full-text search and change the query in one place.

## Storage

Avatars use `StorageProvider` (`src/lib/server/storage/index.ts`) with a local-disk driver. For serverless or multi-instance hosting, implement the three methods (`put`, `get`, `delete`) for an object store (S3, R2, GCS) and select it in `createServices()`. An S3 driver is not included in this version.
