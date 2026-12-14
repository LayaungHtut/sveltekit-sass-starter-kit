<script lang="ts">
	import { resolve } from '$app/paths';
	import { LogOut, ShieldCheck, User } from '$lib/components/icons';
	import Avatar from '$lib/components/ui/Avatar.svelte';
	import Menu from '$lib/components/ui/Menu.svelte';

	interface Props {
		user: { name: string; email: string; avatarUrl: string | null };
	}
	let { user }: Props = $props();
</script>

<Menu label="Account" align="end">
	{#snippet trigger(attrs)}
		<button type="button" {...attrs} class="rounded-full hover:ring-4 hover:ring-accent">
			<Avatar name={user.name} src={user.avatarUrl} size="sm" />
			<span class="sr-only">Open account menu</span>
		</button>
	{/snippet}

	<div class="px-2.5 py-2">
		<p class="truncate text-sm font-medium">{user.name}</p>
		<p class="truncate text-xs text-muted-foreground">{user.email}</p>
	</div>
	<div role="separator"></div>
	<a role="menuitem" href={resolve('/app/settings/profile')}><User aria-hidden="true" /> Profile</a>
	<a role="menuitem" href={resolve('/app/settings/security')}>
		<ShieldCheck aria-hidden="true" /> Security
	</a>
	<div role="separator"></div>
	<form method="POST" action="/logout">
		<button type="submit" role="menuitem"><LogOut aria-hidden="true" /> Sign out</button>
	</form>
</Menu>
