<script lang="ts">
	import { resolve } from '$app/paths';
	import Seo from '$lib/components/Seo.svelte';
	import OrganizationMark from '$lib/components/brand/OrganizationMark.svelte';
	import Button, { buttonClass } from '$lib/components/ui/Button.svelte';
	import {
		ArrowRight,
		Bell,
		BookOpen,
		Building2,
		Check,
		Command,
		CreditCard,
		Database,
		Download,
		ExternalLink,
		FlaskConical,
		Gauge,
		KeyRound,
		Lock,
		Mail,
		Palette,
		ScrollText,
		ShieldCheck,
		Users
	} from '$lib/components/icons';
	import { brand } from '$lib/config/brand';
	import { marketing } from '$lib/config/marketing';

	const org = brand.organization;

	const features = [
		{
			icon: Lock,
			title: 'Authentication',
			text: 'Registration, sign-in, email verification, password reset and change, email change, and per-device session management. scrypt password hashing and hashed session tokens.'
		},
		{
			icon: Building2,
			title: 'Organizations & roles',
			text: 'Multi-tenant organizations with invitations, owner/admin/member roles, a single permission map and last-owner protection.'
		},
		{
			icon: ShieldCheck,
			title: 'Tenant isolation, tested',
			text: 'Every org-scoped query takes the organization id. Integration tests verify that IDs from another organization behave exactly like missing records.'
		},
		{
			icon: KeyRound,
			title: 'API keys & REST API',
			text: 'Scoped, expiring, revocable keys stored as hashes. A /api/v1 wrapper with validation, consistent JSON errors and per-key rate limits.'
		},
		{
			icon: ScrollText,
			title: 'Audit log',
			text: 'Security and business events written in the same transaction as the change, with redacted metadata, filters and pagination.'
		},
		{
			icon: CreditCard,
			title: 'Billing layer',
			text: 'Plans and entitlements in one file, a Stripe adapter with signature-verified, idempotent webhooks — and it runs fine with no provider at all.'
		},
		{
			icon: Mail,
			title: 'Email adapters',
			text: 'Transactional templates, Resend and Postmark adapters over plain HTTP, and a local dev mailbox so every flow works offline.'
		},
		{
			icon: Bell,
			title: 'Notifications',
			text: 'In-app notifications with unread counts and per-category email/in-app preferences.'
		},
		{
			icon: Command,
			title: 'Command palette',
			text: 'Ctrl/⌘ + K to jump anywhere, switch organizations, create projects and search projects and members live.'
		},
		{
			icon: Users,
			title: 'Onboarding',
			text: 'A short, skippable first-run flow: workspace, profile, first project — with pending invitations surfaced automatically.'
		},
		{
			icon: Download,
			title: 'Data export & deletion',
			text: 'JSON export for users and organizations, and an account deletion flow that refuses to orphan shared organizations.'
		},
		{
			icon: Palette,
			title: 'Themeable UI',
			text: 'Light, dark and system themes from one set of design tokens, responsive layouts and keyboard-friendly components.'
		}
	];

	const security = [
		'Session tokens and API keys are stored only as SHA-256 hashes',
		'scrypt password hashing with upgradeable parameters',
		'CSRF protection via origin checks; SameSite, HttpOnly, __Host- cookies',
		'Strict Content-Security-Policy with hashed/nonced scripts',
		'Rate limits on sign-in, sign-up, resets and the API (memory or PostgreSQL store)',
		'Server-side authorization on every load, action and endpoint',
		'Open-redirect protection, magic-byte checks for uploads, redacted logs'
	];

	const testing = [
		{
			title: 'Unit',
			text: 'Validation, permissions and role rules, crypto helpers, rate limiter, webhook signatures, redaction.'
		},
		{
			title: 'Integration',
			text: 'Real PostgreSQL (PGlite in-process, or a Postgres server in CI): auth, sessions, tenant isolation, API, billing events.'
		},
		{
			title: 'End-to-end',
			text: 'Playwright: registration, sign-in, organizations, projects, permissions, password reset through the dev mailbox, API keys.'
		}
	];
</script>

<Seo />

<!-- Hero -->
<section class="relative overflow-hidden">
	<div class="mx-auto max-w-6xl px-4 pt-16 pb-12 sm:px-6 sm:pt-24">
		<div class="max-w-3xl">
			<p class="text-sm font-semibold text-primary">{marketing.hero.eyebrow}</p>
			<h1 class="mt-3 text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">
				{marketing.hero.title}
			</h1>
			<p class="mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
				{marketing.hero.subtitle}
			</p>
			<div class="mt-8 flex flex-wrap gap-3">
				<Button size="lg" href={resolve('/docs/getting-started')}>
					Get started <ArrowRight aria-hidden="true" />
				</Button>
				<Button size="lg" variant="outline" href={resolve('/docs')}>
					<BookOpen aria-hidden="true" /> Read the docs
				</Button>
			</div>
		</div>
		<figure class="mt-14 overflow-hidden rounded-xl border border-border bg-muted shadow-xl">
			<img
				src="/screenshots/dashboard-light.png"
				alt="The {brand.name} dashboard showing an organization overview with project counts, members, plan usage and recent activity"
				width="1440"
				height="900"
				class="block w-full dark:hidden"
			/>
			<img
				src="/screenshots/dashboard-dark.png"
				alt="The {brand.name} dashboard in dark mode"
				width="1440"
				height="900"
				class="hidden w-full dark:block"
				loading="lazy"
			/>
			<figcaption class="sr-only">
				Screenshot of the running application with development seed data.
			</figcaption>
		</figure>
		<p class="mt-3 text-center text-xs text-muted-foreground">
			Screenshot of the app running locally with the included development seed data.
		</p>
	</div>
</section>

<!-- Problem -->
<section class="border-y border-border bg-subtle">
	<div class="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-2">
		<div>
			<h2 class="text-2xl font-semibold tracking-tight text-balance">{marketing.problem.title}</h2>
			<p class="mt-4 text-muted-foreground">{marketing.problem.answer}</p>
		</div>
		<ul class="space-y-3">
			{#each marketing.problem.items as item (item)}
				<li class="flex gap-3 rounded-lg border border-border bg-surface p-4 text-sm">
					<Check class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />{item}
				</li>
			{/each}
		</ul>
	</div>
</section>

<!-- Features -->
<section id="features" class="scroll-mt-20">
	<div class="mx-auto max-w-6xl px-4 py-20 sm:px-6">
		<h2 class="text-3xl font-semibold tracking-tight">What’s included</h2>
		<p class="mt-3 max-w-2xl text-muted-foreground">
			Each feature below is implemented end to end — database, server logic, UI and tests — not a
			placeholder screen.
		</p>
		<ul
			class="mt-10 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3"
		>
			{#each features as feature (feature.title)}
				<li class="bg-background p-6">
					<feature.icon class="size-5 text-primary" />
					<h3 class="mt-4 font-semibold">{feature.title}</h3>
					<p class="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.text}</p>
				</li>
			{/each}
		</ul>
	</div>
</section>

<!-- Architecture -->
<section id="architecture" class="scroll-mt-20 border-y border-border bg-subtle">
	<div class="mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
		<div>
			<h2 class="text-3xl font-semibold tracking-tight">Boring architecture, on purpose</h2>
			<p class="mt-4 text-muted-foreground">
				Routes stay thin. Guards establish who is asking and for which organization. Plain service
				functions hold the business rules and receive their dependencies — database, email, billing,
				rate limiter — so they are easy to test and easy to replace.
			</p>
			<ul class="mt-6 grid grid-cols-2 gap-2 text-sm">
				{#each ['SvelteKit 2 · Svelte 5', 'TypeScript (strict)', 'Drizzle ORM', 'PostgreSQL / PGlite', 'Zod validation', 'Tailwind CSS 4', 'Vitest', 'Playwright'] as tech (tech)}
					<li class="flex items-center gap-2">
						<Check class="size-4 text-primary" aria-hidden="true" />{tech}
					</li>
				{/each}
			</ul>
			<Button variant="outline" class="mt-8" href={resolve('/docs/architecture')}>
				Architecture guide <ArrowRight aria-hidden="true" />
			</Button>
		</div>
		<figure aria-label="Request flow diagram" class="space-y-3 text-sm">
			{#each [{ title: 'Routes', text: 'Pages & form actions · /api/v1 endpoints · webhooks' }, { title: 'Guards', text: 'Session or API key · organization membership · permissions · feature flags' }, { title: 'Services', text: 'Business rules · transactions · audit entries · plan limits' }, { title: 'Drizzle ORM', text: 'Typed schema · SQL migrations' }] as layer, index (layer.title)}
				<div class="rounded-lg border border-border bg-surface p-4">
					<p class="font-semibold">{index + 1}. {layer.title}</p>
					<p class="mt-1 text-muted-foreground">{layer.text}</p>
				</div>
			{/each}
			<div class="grid grid-cols-2 gap-3">
				<div class="rounded-lg border border-dashed border-border p-4">
					<p class="flex items-center gap-2 font-semibold">
						<Database class="size-4" aria-hidden="true" /> PostgreSQL
					</p>
					<p class="mt-1 text-muted-foreground">PGlite locally, any Postgres in production</p>
				</div>
				<div class="rounded-lg border border-dashed border-border p-4">
					<p class="font-semibold">Providers</p>
					<p class="mt-1 text-muted-foreground">Email · Billing · Storage · Rate limits</p>
				</div>
			</div>
		</figure>
	</div>
</section>

<!-- Developer experience -->
<section class="mx-auto max-w-6xl px-4 py-20 sm:px-6">
	<div class="grid gap-12 lg:grid-cols-2">
		<div>
			<h2 class="text-3xl font-semibold tracking-tight">Running in three commands</h2>
			<p class="mt-4 text-muted-foreground">
				<code class="font-mono text-sm">npm run setup</code> creates your
				<code class="font-mono text-sm">.env</code>, validates it, runs migrations and seeds
				clearly-labelled demo data. No Docker, no external accounts, no API keys required.
			</p>
			<ul class="mt-6 space-y-2 text-sm text-muted-foreground">
				<li class="flex gap-2">
					<Gauge class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />Configuration
					validated at startup with actionable messages
				</li>
				<li class="flex gap-2">
					<FlaskConical class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />Tests run
					against a real PostgreSQL engine, in-process
				</li>
				<li class="flex gap-2">
					<BookOpen class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />A guide for
					every part of the system
				</li>
			</ul>
		</div>
		<pre
			class="overflow-x-auto rounded-xl border border-border bg-foreground p-6 font-mono text-sm leading-7 text-background"><code
				><span class="opacity-60">$</span> npm install
<span class="opacity-60">$</span> npm run setup
<span class="opacity-60">$</span> npm run dev

<span class="opacity-60"
					># → http://localhost:5173
# Sign in as avery@example.com (dev seed data)</span
				></code
			></pre>
	</div>
</section>

<!-- Security & testing -->
<section id="security" class="scroll-mt-20 border-y border-border bg-subtle">
	<div class="mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
		<div>
			<h2 class="text-3xl font-semibold tracking-tight">Security as a feature</h2>
			<ul class="mt-6 space-y-3 text-sm">
				{#each security as item (item)}
					<li class="flex gap-3">
						<ShieldCheck class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />{item}
					</li>
				{/each}
			</ul>
			<p class="mt-6 text-sm text-muted-foreground">
				These are engineering measures, not a certification. The security guide lists what is
				covered and what you must review for your own deployment.
			</p>
		</div>
		<div>
			<h2 class="text-3xl font-semibold tracking-tight">Tested where it matters</h2>
			<ul class="mt-6 space-y-3">
				{#each testing as item (item.title)}
					<li class="rounded-lg border border-border bg-surface p-4">
						<p class="text-sm font-semibold">{item.title}</p>
						<p class="mt-1 text-sm text-muted-foreground">{item.text}</p>
					</li>
				{/each}
			</ul>
		</div>
	</div>
</section>

<!-- Customization -->
<section class="mx-auto max-w-6xl px-4 py-20 sm:px-6">
	<h2 class="text-3xl font-semibold tracking-tight">Make it yours</h2>
	<dl class="mt-8 grid gap-6 text-sm sm:grid-cols-2 lg:grid-cols-4">
		{#each [{ file: 'src/lib/config/brand.ts', text: 'Product name, owner attribution, support email, social links and metadata.' }, { file: 'src/app.css', text: 'Color tokens for light and dark mode, fonts, radii.' }, { file: 'src/lib/config/plans.ts', text: 'Plans and limits enforced by the entitlement checks.' }, { file: 'src/lib/config/features.ts', text: 'Feature flags: organizations, API keys, billing, notifications.' }] as item (item.file)}
			<div>
				<dt class="font-mono text-xs font-medium text-primary">{item.file}</dt>
				<dd class="mt-2 text-muted-foreground">{item.text}</dd>
			</div>
		{/each}
	</dl>
</section>

<!-- Pricing -->
<section id="pricing" class="scroll-mt-20 border-y border-border bg-subtle">
	<div class="mx-auto max-w-6xl px-4 py-20 sm:px-6">
		<h2 class="text-3xl font-semibold tracking-tight">Pricing</h2>
		<p class="mt-3 max-w-2xl text-muted-foreground">
			Pricing for {brand.name} has not been announced yet. This is what a license includes today.
		</p>
		<div class="mt-8 max-w-md rounded-xl border border-border bg-surface p-6">
			<p class="text-sm font-semibold text-primary">{brand.name} license</p>
			<p class="mt-2 text-3xl font-semibold">Price to be announced</p>
			<ul class="mt-6 space-y-2 text-sm">
				{#each [`Full source code (${brand.license})`, 'Documentation and upgrade notes', 'Unlimited projects built with it'] as item (item)}
					<li class="flex items-center gap-2">
						<Check class="size-4 text-primary" aria-hidden="true" />{item}
					</li>
				{/each}
			</ul>
		</div>
	</div>
</section>

<!-- FAQ -->
<section class="mx-auto max-w-3xl px-4 py-20 sm:px-6">
	<h2 class="text-3xl font-semibold tracking-tight">Questions</h2>
	<div class="mt-8 divide-y divide-border border-y border-border">
		{#each marketing.faq as item (item.q)}
			<details class="group py-4">
				<summary
					class="flex cursor-pointer list-none items-center justify-between gap-4 font-medium"
				>
					{item.q}
					<span
						class="text-muted-foreground transition-transform group-open:rotate-45"
						aria-hidden="true">+</span
					>
				</summary>
				<p class="mt-3 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
			</details>
		{/each}
	</div>
</section>

<!-- About the owner -->
{#if org && marketing.about}
	<section id="about" class="scroll-mt-20 border-y border-border bg-subtle">
		<div class="mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-5">
			<div class="lg:col-span-2">
				<OrganizationMark class="size-16" />
				<p class="mt-6 text-sm font-semibold text-primary">About {org.name}</p>
				<h2 class="mt-2 text-3xl font-semibold tracking-tight">{marketing.about.title}</h2>
				<p class="mt-4 text-muted-foreground">{org.about}</p>
				<p class="mt-4 text-sm text-muted-foreground">
					{org.name} — {org.fullName}{#if org.slogan}<br /><span
							class="text-xs font-medium tracking-widest uppercase">{org.slogan}</span
						>{/if}
				</p>
				{#if org.url}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external link -->
					<a href={org.url} rel="noopener" class={[buttonClass('outline'), 'mt-6']}>
						{org.name} on GitHub <ExternalLink aria-hidden="true" />
					</a>
				{/if}
			</div>
			<ul class="space-y-3 lg:col-span-3">
				{#each marketing.about.points as point (point.title)}
					<li class="rounded-lg border border-border bg-surface p-5">
						<p class="font-semibold">{point.title}</p>
						<p class="mt-1 text-sm leading-relaxed text-muted-foreground">{point.text}</p>
					</li>
				{/each}
			</ul>
		</div>
	</section>
{/if}

<!-- CTA -->
<section class="mx-auto max-w-6xl px-4 pt-20 pb-24 sm:px-6">
	<div class="rounded-2xl bg-primary px-6 py-14 text-center text-primary-foreground sm:px-12">
		<h2 class="text-3xl font-semibold tracking-tight text-balance">
			Start on the product, not the plumbing.
		</h2>
		<p class="mx-auto mt-3 max-w-xl opacity-90">
			Clone it, run three commands, and read how every part works.
		</p>
		<div class="mt-8 flex flex-wrap justify-center gap-3">
			<Button size="lg" variant="secondary" href={resolve('/docs/getting-started')}>
				Getting started guide
			</Button>
		</div>
	</div>
</section>
