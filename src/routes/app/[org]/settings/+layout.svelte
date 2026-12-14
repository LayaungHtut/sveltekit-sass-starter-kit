<script lang="ts">
	import SubNav from '$lib/components/app/SubNav.svelte';
	import { organizationSettingsNav } from '$lib/components/app/navigation';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';

	let { data, children } = $props();
	const items = $derived(
		organizationSettingsNav(
			{ slug: data.organization.slug, name: data.organization.name, role: data.role },
			data.features
		)
	);
</script>

<PageHeader title="Organization settings" description="Settings for {data.organization.name}." />
<SubNav {items} label="Organization settings" />
{@render children()}
