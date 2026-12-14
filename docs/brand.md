# Brand

SaaSForge is an official product of YOUTHs. This page defines how the product and its owner are named and shown, where every brand element lives in the code, and how to change it — whether you are on the YOUTHs team updating the product or a developer turning SaaSForge into your own product.

## Product identity

| Element               | Value                                                                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product name          | **SaaSForge**                                                                                                                                                                                                             |
| Full product name     | **SaaSForge by YOUTHs**                                                                                                                                                                                                   |
| Owner and publisher   | **YOUTHs** — Youth Opportunities United Through Human Skills                                                                                                                                                              |
| Tagline               | Production-ready SaaS infrastructure for SvelteKit.                                                                                                                                                                       |
| Positioning statement | SaaSForge by YOUTHs helps developers launch production-ready SaaS applications faster by providing authentication, organizations, permissions, APIs, testing infrastructure and professional architecture out of the box. |
| Category              | SvelteKit SaaS starter kit (source code you own, not a hosted service)                                                                                                                                                    |

## The relationship between SaaSForge and YOUTHs

**SaaSForge is the product. YOUTHs is the organization behind it.** The product keeps its own name; the owner is credited next to it, never merged into it.

Use:

- "SaaSForge by YOUTHs" — the full product name, in headers, titles and the first mention on a page.
- "Built by YOUTHs", "Created by YOUTHs", "Powered by YOUTHs", "An official YOUTHs product" — attribution lines.
- "Part of the YOUTHs technology ecosystem" — where the wider organization is relevant.
- "SaaSForge" on its own — in running text after the first mention, and inside the app.

Avoid:

- Renaming the product ("YOUTHs SaaS", "YOUTHs Forge") or dropping "SaaSForge".
- Legal-entity wording that is not documented: "YOUTHs Inc.", "YOUTHs Ltd.", "a registered company".
- Claims that are not established: customer names or counts, user numbers, testimonials, partners, sponsors, revenue, certifications or awards.

### About YOUTHs

YOUTHs (Youth Opportunities United Through Human Skills) is a youth-driven organization that builds technology products while creating opportunities for young developers and designers to gain practical, real-project experience. Its slogan is **UNITE • INSPIRE • IMPACT**. YOUTHs publishes its code under the [YOUTHsOrg](https://github.com/YOUTHsOrg) GitHub organization.

### Writing the names

- **YOUTHs** — capital "YOUTH", lowercase "s". Not "Youths", "YOUTHS" or "Youth's".
- **Youth Opportunities United Through Human Skills** — the expanded name, used at most once per page (About sections, legal notices).
- **SaaSForge** — one word: "SaaS" + "Forge". Not "SaasForge" or "SaaS Forge".
- Tone: professional, clear and friendly. Plain language over corporate jargon.

## Where the brand appears

Owner attribution is deliberately limited to places where people look for "who made this". The product UI inside `/app` shows only the product.

| Location                     | What is shown                                                          | Source                                  |
| ---------------------------- | ---------------------------------------------------------------------- | --------------------------------------- |
| Marketing header             | SaaSForge mark, "SaaSForge **by YOUTHs**"                              | `Logo.svelte` (`byline`)                |
| Landing page — About section | YOUTHs mark, About text, expanded name, slogan, GitHub link            | `brand.organization`, `marketing.about` |
| Landing page — FAQ           | "Who is behind SaaSForge?"                                             | `marketing.faq`                         |
| Marketing footer             | "Created by YOUTHs. Part of the YOUTHs technology ecosystem.", © line  | `src/routes/(marketing)/+layout.svelte` |
| Docs pages                   | "SaaSForge by YOUTHs documentation" above each page title              | `src/routes/(marketing)/docs/`          |
| Page metadata                | Default title, `og:site_name`, `author`, description                   | `Seo.svelte`                            |
| Sign-in / sign-up pages      | © line with the full product name                                      | `src/routes/(auth)/+layout.svelte`      |
| Error pages                  | Full product name below the actions                                    | `src/routes/+error.svelte`              |
| Transactional emails         | Product name at the top, full product name in the footer and text body | `src/lib/server/email/templates.ts`     |
| App shell (`/app`)           | Product mark and name only                                             | `AppSidebar.svelte`                     |
| `LICENSE`, `package.json`    | Copyright holder, `author`, `description`                              | edited by hand                          |

## Configuration

Everything above reads from **`src/lib/config/brand.ts`**:

```ts
export const organization: Organization = {
	name: 'YOUTHs',
	fullName: 'Youth Opportunities United Through Human Skills',
	slogan: 'Unite • Inspire • Impact',
	about: '…', // the About section text
	url: 'https://github.com/YOUTHsOrg',
	logo: { src: '/brand/youths-mark-192.png', width: 192, height: 192 }
};

const productName = 'SaaSForge';
const owner: Organization | null = organization; // null = no owner attribution anywhere
const fullName = owner ? `${productName} by ${owner.name}` : productName;

export const brand: Brand = {
	name: productName,
	fullName, // "SaaSForge by YOUTHs"
	tagline: '…',
	description: '…', // meta description and Open Graph
	supportEmail: 'support@example.com',
	copyrightHolder: 'YOUTHs',
	license: 'MIT License',
	organization: owner,
	colors: { primary: '#4f46e5', themeLight: '#fcfcfd', themeDark: '#0f1117' },
	social: { github: 'https://github.com/YOUTHsOrg', linkedin: null, facebook: null, x: null },
	ogImage: '/og-image.png'
};
```

Social links set to `null` are hidden. The landing-page copy that mentions the owner (`src/lib/config/marketing.ts`) is built from these values, so changing the owner there changes it everywhere.

## Brand assets

| Asset            | File                                                      | Notes                                                                                                                                    |
| ---------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| SaaSForge mark   | `src/lib/components/brand/Logo.svelte`                    | Inline SVG: stacked layers on a tile with an indigo-to-blue gradient (`#4f46e5` → `#1d6fb8`), linking the product to the YOUTHs palette. |
| Favicon          | `static/favicon.svg`                                      | Same mark as the logo.                                                                                                                   |
| YOUTHs mark      | `static/brand/youths-mark-64.png`, `-192.png`, `-512.png` | Transparent PNG. Its navy body needs a light background: `OrganizationMark.svelte` places it on a white tile in dark mode.               |
| Open Graph image | `static/og-image.png`                                     | 1200×630 capture of the landing page. Regenerate with `npm run screenshots`.                                                             |
| Screenshots      | `static/screenshots/`                                     | Real captures of the app with seed data. Regenerate with `npm run screenshots`.                                                          |

### Colors

| Token           | Value                              | Use                                                                                                              |
| --------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Product primary | `oklch(0.51 0.21 277)` ≈ `#4f46e5` | Buttons, links and focus rings in the UI (`--primary` in `src/app.css`), email buttons (`brand.colors.primary`). |
| YOUTHs navy     | `#161A5A`                          | Taken from the YOUTHs logo. For YOUTHs-branded material, not the product UI.                                     |
| YOUTHs indigo   | `#343899`                          | Taken from the YOUTHs logo.                                                                                      |
| YOUTHs cyan     | `#00D1F0`                          | Taken from the YOUTHs logo. Low contrast on white: use for accents, never for body text.                         |

The UI colors are design tokens in `src/app.css`; see [Customization](./customization.md#colors-fonts-and-radii). Keep `brand.colors.primary` equal to the light-mode `--primary` so emails match the app.

## Updating the brand (YOUTHs team)

1. Edit `src/lib/config/brand.ts`. Fill in the social links (`linkedin`, `facebook`, `x`) and the support email once the official addresses are confirmed.
2. Replacing the YOUTHs logo: export a square, transparent PNG to `static/brand/` at 64, 192 and 512 px, and keep the file names (or update `organization.logo`).
3. Keep the copyright holder identical in `LICENSE`, `brand.copyrightHolder` and `package.json` (`author`).
4. Run `npm run check` and `npm run test:e2e` — the end-to-end suite includes automated accessibility checks in light and dark mode that catch contrast problems.
5. Regenerate screenshots and the Open Graph image: start `npm run dev`, then run `npm run screenshots`.

## Making it your own product (buyers and builders)

When you build your own SaaS on SaaSForge, your product should carry your brand, not ours:

1. In `src/lib/config/brand.ts`, set `productName`, `tagline`, `description`, `supportEmail`, `copyrightHolder`, `license` and `social`.
2. Either replace `organization` with your own company's details, or set `owner` to `null` to remove every "by …" line, the About section and the owner FAQ entry.
3. Replace `Logo.svelte`, `static/favicon.svg`, and delete `static/brand/` if you do not use it.
4. Replace the landing-page copy in `src/lib/config/marketing.ts`, set `EMAIL_FROM` in `.env`, and update `name`, `description` and `author` in `package.json`.
5. Regenerate the screenshots and Open Graph image (`npm run screenshots`).

The YOUTHs name and logo identify the creator of SaaSForge. Please do not use them in a way that presents your product as made, endorsed or supported by YOUTHs. The copyright notice in `LICENSE` must stay with the code, as the license requires.
