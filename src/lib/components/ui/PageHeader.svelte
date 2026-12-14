<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		description?: string;
		actions?: Snippet;
		/** Content above the title, e.g. a back link. */
		eyebrow?: Snippet;
	}
	let { title, description, actions, eyebrow }: Props = $props();
</script>

<header class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
	<div class="min-w-0 space-y-1">
		{@render eyebrow?.()}
		<h1 class="truncate text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
		{#if description}
			<p class="max-w-2xl text-sm text-muted-foreground">{description}</p>
		{/if}
	</div>
	{#if actions}
		<div class="flex shrink-0 flex-wrap items-center gap-2">{@render actions()}</div>
	{/if}
</header>
