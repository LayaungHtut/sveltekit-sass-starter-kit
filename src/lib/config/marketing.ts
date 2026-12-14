import { brand } from './brand';

const org = brand.organization;

/**
 * Marketing copy for the landing page. Replace it with your own product's story.
 * Rule of thumb: only claim what the product does and what you have verified. No invented
 * customer logos, testimonials, user counts, partners or benchmarks.
 *
 * Product and owner names come from `brand.ts`; the About section is `brand.organization.about`.
 */
export const marketing = {
	hero: {
		eyebrow: 'SvelteKit SaaS starter kit',
		title: 'Build your SaaS without rebuilding the foundation.',
		subtitle:
			'Production-ready SaaS infrastructure for SvelteKit. Authentication, organizations, permissions, APIs, testing infrastructure and a documented architecture come out of the box, so your team starts on the product instead of the plumbing.'
	},
	problem: {
		title: 'Every SaaS starts with the same few months of plumbing',
		items: [
			'Sign-up, sessions, password resets and email verification',
			'Organizations, invitations, roles — and tenant isolation that actually holds',
			'API keys, rate limits, audit trails and data export',
			'Billing state that follows the payment provider, not the redirect'
		],
		answer: `${brand.name} implements these as readable, tested code you own — not a hosted service and not a pile of UI mockups.`
	},
	/** "About" section on the landing page. `null` (no `brand.organization`) hides it. */
	about: org
		? {
				title: `Built by ${org.name}`,
				points: [
					{
						title: `An official ${org.name} product`,
						text: `${brand.name} is designed, built and published by ${org.name}. Source code, documentation and releases come from one accountable owner.`
					},
					{
						title: `Part of the ${org.name} technology ecosystem`,
						text: `${org.name} brings technical and creative young talent together on real projects, across software, design and more.`
					},
					{
						title: 'Honest by default',
						text: 'The product pages and documentation state what is included, what is not, and what has not been verified. No invented customers, numbers or endorsements.'
					}
				]
			}
		: null,
	faq: [
		{
			q: 'Do I need Docker, a database server or any accounts to try it?',
			a: 'No. Local development uses PGlite, which is PostgreSQL compiled to WebAssembly and stored in a folder inside the project. Emails go to a local dev mailbox. Docker Compose is included if you prefer a regular PostgreSQL server.'
		},
		{
			q: 'Which database does it use in production?',
			a: 'PostgreSQL. The same Drizzle schema and SQL migrations run on PGlite locally and on any PostgreSQL 14+ server (managed or self-hosted).'
		},
		{
			q: 'Are payments included?',
			a: 'A provider-independent billing layer is included, with a Stripe adapter (Checkout, Billing Portal, signed webhooks, idempotent event processing). Without Stripe credentials the app runs normally on the free plan. You need your own Stripe account to take real payments, and you should run the test-mode checklist in the billing guide before launch.'
		},
		{
			q: 'Is social login (OAuth) included?',
			a: 'Not in this version. Email and password authentication is implemented; the authentication guide explains where an OAuth provider plugs in.'
		},
		{
			q: 'Where can I deploy it?',
			a: 'Anywhere Node.js 22+ runs with a PostgreSQL database: a VPS, Fly.io, Render, Railway, a container platform, and so on. The deployment guide covers environment variables, migrations and scheduled cleanup.'
		},
		...(org
			? [
					{
						q: `Who is behind ${brand.name}?`,
						a: `${brand.fullName} is created and published by ${org.name} (${org.fullName}), a youth-driven organization that builds technology products and gives young developers and designers real-project experience.`
					}
				]
			: []),
		{
			q: 'Can I use it for client work or commercial products?',
			a: `Yes. The code is currently released under the ${brand.license}. Third-party dependencies and their licenses are listed in THIRD_PARTY_LICENSES.md.`
		}
	]
} as const;
