/**
 * Brand configuration: the one file that defines who the product is and who stands behind it.
 *
 * Two identities live here:
 * - `brand` is the product (SaaSForge). Its name appears in page titles, emails, the logo
 *   wordmark and the app shell.
 * - `organization` is the owner and publisher (YOUTHs). It appears in attribution only: the
 *   marketing footer and "About" section, docs, error pages, email footers and the copyright line.
 *
 * Building your own product on SaaSForge? Replace the values below with your own, or set
 * `owner` to `null` to remove every owner attribution from the UI.
 *
 * UI colors live in `src/app.css` (design tokens); `brand.colors` below is for places that cannot
 * read CSS (HTML emails, the browser theme color). Logo files: `Logo.svelte`, `static/favicon.svg`
 * and `static/brand/`. Full guide: docs/brand.md.
 */

export interface Organization {
	/** Short name used in running text: "Built by YOUTHs". */
	name: string;
	/** Expanded name, used once per page at most (About section, legal notices). */
	fullName: string;
	slogan: string | null;
	/** Two or three factual sentences. No invented numbers, clients or partners. */
	about: string;
	/** Public home of the organization; `null` hides the link. */
	url: string | null;
	/** Square logo mark under /static. Must look right on light and dark backgrounds. */
	logo: { src: string; width: number; height: number } | null;
}

export interface SocialLinks {
	github: string | null;
	linkedin: string | null;
	facebook: string | null;
	/** Twitter/X handle including the @, used for Twitter/X cards. */
	x: string | null;
}

export interface Brand {
	/** Product name. Used on its own in the app UI, titles and emails. */
	name: string;
	/** Product name with its owner — "SaaSForge by YOUTHs". Used where the owner should be visible. */
	fullName: string;
	tagline: string;
	/** Meta description, Open Graph and the default search-result snippet. */
	description: string;
	/** Shown in transactional emails. Replace with a monitored inbox before going live. */
	supportEmail: string;
	/** Name in the copyright line of the footer: the same holder as in `LICENSE` (short form). */
	copyrightHolder: string;
	/** The code license, as shown in the footer and on the landing page. Keep it identical to `LICENSE`. */
	license: string;
	/** The owner shown in attribution. `null` removes "by …", the About section and email credits. */
	organization: Organization | null;
	/** Hex values for contexts without CSS custom properties. Keep them in step with `src/app.css`. */
	colors: {
		/** Buttons and links in emails; matches `--primary` (light). */
		primary: string;
		/** Browser UI color on mobile (`<meta name="theme-color">`). */
		themeLight: string;
		themeDark: string;
	};
	social: SocialLinks;
	/** Path (under /static) of the 1200×630 Open Graph image. `npm run screenshots` regenerates it. */
	ogImage: string;
}

export const organization: Organization = {
	name: 'YOUTHs',
	fullName: 'Youth Opportunities United Through Human Skills',
	slogan: 'Unite • Inspire • Impact',
	about:
		'YOUTHs is a youth-driven organization that builds technology products while creating opportunities for young developers and designers to gain practical, real-project experience. SaaSForge is an official YOUTHs product.',
	url: 'https://github.com/YOUTHsOrg',
	logo: { src: '/brand/youths-mark-192.png', width: 192, height: 192 }
};

const productName = 'SaaSForge';
/** The owner shown in attribution. Set to `null` to show the product name only. */
const owner: Organization | null = organization;
const fullName = owner ? `${productName} by ${owner.name}` : productName;

export const brand: Brand = {
	name: productName,
	fullName,
	tagline: 'Production-ready SaaS infrastructure for SvelteKit.',
	description: `${fullName} helps developers launch production-ready SaaS applications faster, with authentication, organizations, permissions, APIs, testing infrastructure and a documented architecture out of the box.`,
	supportEmail: 'support@example.com',
	copyrightHolder: 'YOUTHs',
	license: 'MIT License',
	organization: owner,
	colors: {
		primary: '#4f46e5',
		themeLight: '#fcfcfd',
		themeDark: '#0f1117'
	},
	social: {
		github: 'https://github.com/YOUTHsOrg',
		// Placeholders: fill in the official profile URLs once confirmed.
		linkedin: null,
		facebook: null,
		x: null
	},
	ogImage: '/og-image.png'
};
