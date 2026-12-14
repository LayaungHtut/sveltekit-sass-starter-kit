<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROLE_LABELS } from '$lib/authz/roles';
	import { Check, ChevronsUpDown, Plus } from '$lib/components/icons';
	import Avatar from '$lib/components/ui/Avatar.svelte';
	import Menu from '$lib/components/ui/Menu.svelte';
	import type { OrganizationSummary } from './navigation';

	interface Props {
		organizations: OrganizationSummary[];
		current: OrganizationSummary | null;
		canCreate: boolean;
	}
	let { organizations, current, canCreate }: Props = $props();
</script>

<Menu label="Switch organization">
	{#snippet trigger(attrs)}
		<button
			type="button"
			{...attrs}
			class="flex w-full items-center gap-2.5 rounded-md border border-border bg-surface px-2.5 py-2 text-left shadow-xs hover:bg-accent"
		>
			{#if current}
				<Avatar name={current.name} size="sm" class="rounded-md" />
				<span class="min-w-0 flex-1">
					<span class="block truncate text-sm font-medium">{current.name}</span>
					<span class="block text-xs text-muted-foreground">{ROLE_LABELS[current.role]}</span>
				</span>
			{:else}
				<span class="flex-1 text-sm text-muted-foreground">Select organization</span>
			{/if}
			<ChevronsUpDown class="size-4 text-muted-foreground" aria-hidden="true" />
		</button>
	{/snippet}

	<p class="px-2.5 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">Organizations</p>
	{#each organizations as org (org.slug)}
		<a role="menuitem" href={resolve('/app/[org]', { org: org.slug })}>
			<Avatar name={org.name} size="xs" class="rounded" />
			<span class="flex-1 truncate">{org.name}</span>
			{#if org.slug === current?.slug}
				<Check class="text-primary" aria-label="Current organization" />
			{/if}
		</a>
	{/each}
	{#if canCreate}
		<div role="separator"></div>
		<a role="menuitem" href={resolve('/app/organizations/new')}>
			<Plus aria-hidden="true" /> Create organization
		</a>
	{/if}
</Menu>
