<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		description?: string;
		children: Snippet;
		footer?: Snippet;
	}
	let { title, description, children, footer }: Props = $props();
</script>

<div class="rounded-xl border border-border bg-surface p-6 shadow-sm sm:p-8">
	<div class="mb-6 space-y-1.5">
		<h1 class="text-xl font-semibold tracking-tight">{title}</h1>
		{#if description}<p class="text-sm text-muted-foreground">{description}</p>{/if}
	</div>
	{@render children()}
</div>
{#if footer}
	<div class="mt-6 text-center text-sm text-muted-foreground">{@render footer()}</div>
{/if}
