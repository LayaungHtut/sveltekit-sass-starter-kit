<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import type { FeatureFlags } from '$lib/config/features';
	import Logo from '$lib/components/brand/Logo.svelte';
	import { Bell, BookOpen, Inbox, Mail, Plus, Settings } from '$lib/components/icons';
	import Badge from '$lib/components/ui/Badge.svelte';
	import ThemeToggle from '$lib/components/ui/ThemeToggle.svelte';
	import { brand } from '$lib/config/brand';
	import OrgSwitcher from './OrgSwitcher.svelte';
	import { isActive, organizationNav, type NavItem, type OrganizationSummary } from './navigation';

	interface Props {
		organizations: OrganizationSummary[];
		current: OrganizationSummary | null;
		features: FeatureFlags;
		unreadCount: number;
		pendingInvitations: number;
		devMailbox: boolean;
	}
	let { organizations, current, features, unreadCount, pendingInvitations, devMailbox }: Props =
		$props();

	const orgItems = $derived(current ? organizationNav(current, features) : []);
	const settingsHref = resolve('/app/settings/profile');
</script>

{#snippet link(item: NavItem, count?: number)}
	{@const active = isActive(item, page.url.pathname)}
	<a
		href={item.href}
		aria-current={active ? 'page' : undefined}
		class={[
			'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors',
			active
				? 'bg-accent font-medium text-foreground'
				: 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
		]}
	>
		<item.icon class={active ? 'size-4 shrink-0 text-primary' : 'size-4 shrink-0'} />
		<span class="flex-1 truncate">{item.label}</span>
		{#if count}<Badge variant="primary">{count}</Badge>{/if}
	</a>
{/snippet}

<div class="flex h-full flex-col gap-4 px-3 py-4">
	<a href={resolve('/app')} class="px-1.5" aria-label="{brand.name} dashboard"><Logo /></a>

	{#if organizations.length > 0 && features.organizations}
		<OrgSwitcher {organizations} {current} canCreate={features.organizations} />
	{/if}

	<nav aria-label="Main" class="flex flex-1 flex-col gap-6 overflow-y-auto">
		{#if current}
			<ul class="space-y-0.5">
				{#each orgItems as item (item.href)}
					<li>{@render link(item)}</li>
				{/each}
			</ul>
		{:else}
			<div class="rounded-md border border-dashed border-border p-3 text-sm">
				<p class="text-muted-foreground">You’re not in an organization yet.</p>
				<a
					href={resolve('/onboarding')}
					class="mt-2 inline-flex items-center gap-1 font-medium text-primary hover:underline"
				>
					<Plus class="size-4" aria-hidden="true" /> Create one
				</a>
			</div>
		{/if}

		<div>
			<p class="px-2.5 pb-1 text-xs font-medium text-muted-foreground">You</p>
			<ul class="space-y-0.5">
				{#if features.notifications}
					<li>
						{@render link(
							{ label: 'Notifications', href: resolve('/app/notifications'), icon: Bell },
							unreadCount
						)}
					</li>
				{/if}
				{#if pendingInvitations > 0}
					<li>
						{@render link(
							{ label: 'Invitations', href: resolve('/app/invitations'), icon: Mail },
							pendingInvitations
						)}
					</li>
				{/if}
				<li>
					{@render link({ label: 'Account settings', href: settingsHref, icon: Settings })}
				</li>
			</ul>
		</div>
	</nav>

	<div class="space-y-3 border-t border-border pt-4">
		{#if devMailbox}
			<a
				href={resolve('/dev/mailbox')}
				class="flex items-center gap-2 px-2.5 text-xs text-muted-foreground hover:text-foreground"
			>
				<Inbox class="size-3.5" aria-hidden="true" /> Dev mailbox
			</a>
		{/if}
		<div class="flex items-center justify-between gap-2 px-2.5">
			<a
				href={resolve('/docs')}
				class="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
			>
				<BookOpen class="size-3.5" aria-hidden="true" /> Docs
			</a>
			<ThemeToggle />
		</div>
	</div>
</div>
