<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Logo from '$lib/components/brand/Logo.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import { brand } from '$lib/config/brand';

	const content = $derived.by(() => {
		switch (page.status) {
			case 403:
				return {
					title: 'You don’t have access to this',
					text: 'Your role does not allow this action. Ask an owner or admin of the organization if you need access.'
				};
			case 404:
				return {
					title: 'Page not found',
					text: 'The page may have moved, or you may not have access to it.'
				};
			case 429:
				return { title: 'Slow down a little', text: page.error?.message ?? 'Too many requests.' };
			default:
				return {
					title: page.status >= 500 ? 'Something went wrong' : 'Request could not be completed',
					text: page.error?.message ?? 'Please try again.'
				};
		}
	});
</script>

<svelte:head>
	<title>{content.title} · {brand.name}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main id="main" class="flex min-h-dvh flex-col items-center justify-center px-6 py-16 text-center">
	<a href={resolve('/')} class="mb-10" aria-label="{brand.name} home"><Logo /></a>
	<p class="text-sm font-semibold text-primary">Error {page.status}</p>
	<h1 class="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{content.title}</h1>
	<p class="mt-3 max-w-md text-sm text-muted-foreground">{content.text}</p>
	{#if page.error?.requestId && page.status >= 500}
		<p class="mt-4 text-xs text-muted-foreground">
			Reference: <code class="font-mono">{page.error.requestId}</code>
		</p>
	{/if}
	<div class="mt-8 flex gap-3">
		<Button href={resolve('/app')}>Go to dashboard</Button>
		<Button variant="outline" href={resolve('/')}>Home</Button>
	</div>
	{#if brand.organization}
		<p class="mt-16 text-xs text-muted-foreground">{brand.fullName}</p>
	{/if}
</main>
