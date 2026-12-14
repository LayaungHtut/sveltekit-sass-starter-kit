<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Logo from '$lib/components/brand/Logo.svelte';
	import OrganizationMark from '$lib/components/brand/OrganizationMark.svelte';
	import { ExternalLink, Menu, X } from '$lib/components/icons';
	import Button from '$lib/components/ui/Button.svelte';
	import LocaleSwitcher from '$lib/components/ui/LocaleSwitcher.svelte';
	import ThemeToggle from '$lib/components/ui/ThemeToggle.svelte';
	import { brand } from '$lib/config/brand';
	import { t } from '$lib/i18n';

	let { data, children } = $props();
	let menuOpen = $state(false);

	const links = $derived([
		{ label: t(data.locale, 'nav.features'), href: resolve('/#features') },
		{ label: t(data.locale, 'nav.architecture'), href: resolve('/#architecture') },
		{ label: t(data.locale, 'nav.security'), href: resolve('/#security') },
		{ label: t(data.locale, 'nav.pricing'), href: resolve('/#pricing') },
		{ label: t(data.locale, 'nav.docs'), href: resolve('/docs') },
		...(brand.organization
			? [{ label: t(data.locale, 'nav.about'), href: resolve('/#about') }]
			: [])
	]);

	const org = brand.organization;
	const socialLinks = [
		{ label: 'GitHub', href: brand.social.github },
		{ label: 'LinkedIn', href: brand.social.linkedin },
		{ label: 'Facebook', href: brand.social.facebook }
	].filter((link): link is { label: string; href: string } => Boolean(link.href));

	afterNavigate(() => (menuOpen = false));
</script>

<div class="flex min-h-dvh flex-col">
	<header class="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur">
		<div class="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
			<a href={resolve('/')} aria-label="{brand.fullName} home"><Logo byline /></a>
			<nav aria-label="Main" class="hidden flex-1 md:block">
				<ul class="flex gap-6 text-sm">
					{#each links as link (link.href)}
						<li>
							<a
								href={link.href}
								class="text-muted-foreground transition-colors hover:text-foreground"
								>{link.label}</a
							>
						</li>
					{/each}
				</ul>
			</nav>
			<div class="ml-auto hidden items-center gap-2 md:flex">
				<LocaleSwitcher locale={data.locale} />
				<ThemeToggle />
				<Button variant="ghost" href={resolve('/login')}>{t(data.locale, 'nav.signIn')}</Button>
				<Button href={resolve('/register')}>{t(data.locale, 'nav.tryDemo')}</Button>
			</div>
			<button
				type="button"
				class="ml-auto rounded-md p-2 text-muted-foreground hover:bg-accent md:hidden"
				aria-expanded={menuOpen}
				aria-controls="mobile-menu"
				onclick={() => (menuOpen = !menuOpen)}
			>
				{#if menuOpen}<X class="size-5" aria-hidden="true" />{:else}<Menu
						class="size-5"
						aria-hidden="true"
					/>{/if}
				<span class="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
			</button>
		</div>
		{#if menuOpen}
			<nav id="mobile-menu" aria-label="Mobile" class="border-t border-border px-4 pb-4 md:hidden">
				<ul class="space-y-1 py-3">
					{#each links as link (link.href)}
						<li>
							<a href={link.href} class="block rounded-md px-2 py-2 text-sm hover:bg-accent"
								>{link.label}</a
							>
						</li>
					{/each}
				</ul>
				<div class="flex items-center gap-2">
					<Button variant="outline" href={resolve('/login')} class="flex-1">Sign in</Button>
					<Button href={resolve('/register')} class="flex-1">Try the demo app</Button>
				</div>
				<div class="mt-3"><ThemeToggle /></div>
			</nav>
		{/if}
	</header>

	<main id="main" class="flex-1">{@render children()}</main>

	<footer class="border-t border-border">
		<div class="mx-auto grid max-w-6xl gap-8 px-4 py-12 text-sm sm:px-6 md:grid-cols-5">
			<div class="space-y-3 md:col-span-2">
				<Logo byline />
				<p class="max-w-sm text-muted-foreground">{brand.tagline}</p>
				{#if org}
					<p class="flex max-w-sm items-center gap-2.5 text-xs text-muted-foreground">
						<OrganizationMark class="size-7" />
						<span>
							Created by {org.name}. Part of the {org.name} technology ecosystem.
						</span>
					</p>
				{/if}
			</div>
			<div>
				<p class="font-medium">Product</p>
				<ul class="mt-3 space-y-2 text-muted-foreground">
					<li><a href={resolve('/#features')} class="hover:text-foreground">Features</a></li>
					<li><a href={resolve('/#pricing')} class="hover:text-foreground">Pricing</a></li>
					<li><a href={resolve('/docs')} class="hover:text-foreground">Documentation</a></li>
				</ul>
			</div>
			<div>
				<p class="font-medium">Resources</p>
				<ul class="mt-3 space-y-2 text-muted-foreground">
					<li>
						<a href={resolve('/docs/getting-started')} class="hover:text-foreground"
							>Getting started</a
						>
					</li>
					<li><a href={resolve('/docs/security')} class="hover:text-foreground">Security</a></li>
					<li>
						<a href={resolve('/docs/deployment')} class="hover:text-foreground">Deployment</a>
					</li>
					<li><a href={resolve('/terms')} class="hover:text-foreground">Terms of Service</a></li>
					<li><a href={resolve('/privacy')} class="hover:text-foreground">Privacy Policy</a></li>
				</ul>
			</div>
			{#if org}
				<div>
					<p class="font-medium">{org.name}</p>
					<ul class="mt-3 space-y-2 text-muted-foreground">
						<li><a href={resolve('/#about')} class="hover:text-foreground">About {org.name}</a></li>
						<!-- eslint-disable svelte/no-navigation-without-resolve -- external links -->
						{#each socialLinks as link (link.label)}
							<li>
								<a
									href={link.href}
									rel="noopener"
									class="inline-flex items-center gap-1 hover:text-foreground"
									>{link.label}<ExternalLink class="size-3" aria-hidden="true" /></a
								>
							</li>
						{/each}
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					</ul>
				</div>
			{/if}
		</div>
		<div class="border-t border-border">
			<div
				class="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:justify-between sm:px-6"
			>
				<p>
					© {new Date().getFullYear()}
					{brand.copyrightHolder}. {brand.name} is released under the {brand.license}.
				</p>
				{#if org}<p>{brand.fullName}</p>{/if}
			</div>
		</div>
	</footer>
</div>
