<script lang="ts">
	import { resolve } from '$app/paths';
	import Logo from '$lib/components/brand/Logo.svelte';
	import ThemeToggle from '$lib/components/ui/ThemeToggle.svelte';
	import { brand } from '$lib/config/brand';

	let { children } = $props();
</script>

<div class="flex min-h-dvh flex-col bg-subtle">
	<header class="flex items-center justify-between px-6 py-5">
		<a href={resolve('/')} aria-label="{brand.name} home"><Logo /></a>
		<ThemeToggle />
	</header>
	<main
		id="main"
		class="flex flex-1 items-start justify-center px-4 pt-6 pb-16 sm:items-center sm:pt-0"
	>
		<div class="w-full max-w-sm">
			{@render children()}
		</div>
	</main>
	<footer class="px-6 pb-6 text-center text-xs text-muted-foreground">
		© {new Date().getFullYear()}
		{brand.copyrightHolder}{#if brand.organization}
			· {brand.fullName}{/if}
	</footer>
</div>
