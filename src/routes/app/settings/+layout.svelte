<script lang="ts">
	import SubNav from '$lib/components/app/SubNav.svelte';
	import { accountNav } from '$lib/components/app/navigation';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';

	let { data, children } = $props();
	const items = $derived(accountNav(data.features));
</script>

<PageHeader
	title="Account settings"
	description="Your personal profile, sign-in and notification settings."
/>
<SubNav {items} label="Account settings" />
<div class="max-w-3xl space-y-6">
	{@render children()}
</div>
