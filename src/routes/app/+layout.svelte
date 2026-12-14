<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import AppSidebar from '$lib/components/app/AppSidebar.svelte';
	import Breadcrumbs, { type Crumb } from '$lib/components/app/Breadcrumbs.svelte';
	import CommandPalette from '$lib/components/app/CommandPalette.svelte';
	import UserMenu from '$lib/components/app/UserMenu.svelte';
	import VerifyEmailBanner from '$lib/components/app/VerifyEmailBanner.svelte';
	import { Bell, Menu, Search, X } from '$lib/components/icons';
	import LocaleSwitcher from '$lib/components/ui/LocaleSwitcher.svelte';
	import { toasts } from '$lib/stores/toast.svelte';

	let { data, children } = $props();

	let paletteOpen = $state(false);
	let mobileNav: HTMLDialogElement | undefined = $state();

	afterNavigate(() => mobileNav?.close());

	// Live notification push via SSE, plus a 60s fallback refresh while the tab is visible.
	$effect(() => {
		const interval = setInterval(() => {
			if (document.visibilityState === 'visible') invalidate('app:shell');
		}, 60_000);

		let stream: EventSource | null = null;
		if (data.features.notifications && typeof EventSource !== 'undefined') {
			stream = new EventSource(resolve('/app/notifications/stream'));
			stream.addEventListener('notification', (event) => {
				try {
					const payload = JSON.parse((event as MessageEvent<string>).data) as { title?: string };
					if (payload.title) toasts.info(payload.title);
				} catch {
					// Ignore malformed event payloads.
				}
				invalidate('app:shell');
			});
		}

		return () => {
			clearInterval(interval);
			stream?.close();
		};
	});

	const SEGMENT_LABELS: Record<string, string> = {
		projects: 'Projects',
		new: 'New',
		members: 'Members',
		'audit-log': 'Audit log',
		settings: 'Settings',
		'api-keys': 'API keys',
		billing: 'Billing',
		profile: 'Profile',
		account: 'Account',
		security: 'Security',
		notifications: 'Notifications',
		invitations: 'Invitations',
		organizations: 'Organizations'
	};

	const crumbs = $derived.by((): Crumb[] => {
		const routeId = page.route.id ?? '';
		const org = data.currentOrganization;
		if (routeId.startsWith('/app/[org]') && org) {
			const params = { org: org.slug };
			const items: Crumb[] = [{ label: org.name, href: resolve('/app/[org]', params) }];
			const segments = routeId.slice('/app/[org]'.length).split('/').filter(Boolean);
			for (const segment of segments) {
				if (segment === 'projects')
					items.push({ label: 'Projects', href: resolve('/app/[org]/projects', params) });
				else if (segment === 'settings')
					items.push({ label: 'Settings', href: resolve('/app/[org]/settings', params) });
				else if (segment === '[id]') {
					const project = (page.data as { project?: { name: string } }).project;
					items.push({ label: project?.name ?? 'Project' });
				} else items.push({ label: SEGMENT_LABELS[segment] ?? segment });
			}
			if (segments.length === 0) items.push({ label: 'Dashboard' });
			return items;
		}
		const segments = routeId.slice('/app'.length).split('/').filter(Boolean);
		if (segments[0] === 'settings') {
			return [
				{ label: 'Account settings', href: resolve('/app/settings/profile') },
				{ label: SEGMENT_LABELS[segments[1]] ?? 'Settings' }
			];
		}
		return segments.map((segment) => ({ label: SEGMENT_LABELS[segment] ?? segment }));
	});

	// Platform-specific shortcut label; detected after hydration so server and client HTML match.
	let isMac = $state(false);
	onMount(() => {
		isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
	});
</script>

{#snippet sidebar()}
	<AppSidebar
		organizations={data.organizations}
		current={data.currentOrganization}
		features={data.features}
		unreadCount={data.unreadCount}
		pendingInvitations={data.pendingInvitations}
		devMailbox={data.devMailbox}
	/>
{/snippet}

<div class="min-h-dvh">
	<aside class="fixed inset-y-0 left-0 hidden w-64 border-r border-border bg-muted/30 lg:block">
		{@render sidebar()}
	</aside>

	<!-- Mobile navigation drawer -->
	<dialog
		bind:this={mobileNav}
		aria-label="Navigation"
		class="m-0 h-dvh max-h-dvh w-72 max-w-[85vw] border-r border-border bg-background p-0 text-foreground"
	>
		<button
			type="button"
			class="absolute top-4 right-3 rounded-md p-1.5 text-muted-foreground hover:bg-accent"
			onclick={() => mobileNav?.close()}
		>
			<X class="size-4" aria-hidden="true" /><span class="sr-only">Close navigation</span>
		</button>
		{@render sidebar()}
	</dialog>

	<div class="flex min-h-dvh flex-col lg:pl-64">
		<header
			class="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur sm:px-6 lg:px-8"
		>
			<button
				type="button"
				class="-ml-1.5 rounded-md p-1.5 text-muted-foreground hover:bg-accent lg:hidden"
				onclick={() => mobileNav?.showModal()}
			>
				<Menu class="size-5" aria-hidden="true" /><span class="sr-only">Open navigation</span>
			</button>
			<div class="min-w-0 flex-1"><Breadcrumbs items={crumbs} /></div>
			<button
				type="button"
				onclick={() => (paletteOpen = true)}
				class="flex h-8 items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-sm text-muted-foreground shadow-xs hover:bg-accent sm:w-56"
			>
				<Search class="size-4" aria-hidden="true" />
				<span class="hidden flex-1 text-left sm:inline">Search…</span>
				<span class="sr-only sm:hidden">Search</span>
				<kbd class="hidden font-mono text-[10px] sm:inline">{isMac ? '⌘' : 'Ctrl'} K</kbd>
			</button>
			<LocaleSwitcher locale={data.locale} class="hidden sm:inline-flex" />
			{#if data.features.notifications}
				<a
					href={resolve('/app/notifications')}
					class="relative rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
				>
					<Bell class="size-5" aria-hidden="true" />
					<span class="sr-only">
						Notifications{data.unreadCount ? ` (${data.unreadCount} unread)` : ''}
					</span>
					{#if data.unreadCount > 0}
						<span
							aria-hidden="true"
							class="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-4 font-semibold text-primary-foreground"
						>
							{data.unreadCount > 99 ? '99+' : data.unreadCount}
						</span>
					{/if}
				</a>
			{/if}
			<UserMenu user={data.user} />
		</header>

		{#if !data.user.emailVerified}
			<VerifyEmailBanner email={data.user.email} devMailbox={data.devMailbox} />
		{/if}

		<main id="main" class="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
			{@render children()}
		</main>
	</div>
</div>

<CommandPalette
	bind:open={paletteOpen}
	organizations={data.organizations}
	current={data.currentOrganization}
	features={data.features}
/>
