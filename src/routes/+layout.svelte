<script lang="ts">
	import '../app.css';
	import Toaster from '$lib/components/ui/Toaster.svelte';
	import { brand } from '$lib/config/brand';
	import { theme } from '$lib/stores/theme.svelte';
	import { toasts } from '$lib/stores/toast.svelte';

	let { data, children } = $props();

	$effect(() => theme.init());

	// Flash messages set by the server before a redirect ("Project deleted").
	$effect(() => {
		if (data.flash) toasts.show(data.flash.type, data.flash.message);
	});
</script>

<svelte:head>
	<meta
		name="theme-color"
		content={brand.colors.themeLight}
		media="(prefers-color-scheme: light)"
	/>
	<meta name="theme-color" content={brand.colors.themeDark} media="(prefers-color-scheme: dark)" />
</svelte:head>

<a
	href="#main"
	class="sr-only z-50 rounded-md bg-surface px-4 py-2 text-sm font-medium shadow focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
>
	Skip to content
</a>

{@render children()}

<Toaster />
