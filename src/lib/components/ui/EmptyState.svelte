<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';

	interface Props {
		title: string;
		description?: string;
		icon?: Component<{ class?: ClassValue; 'aria-hidden'?: 'true' }>;
		class?: ClassValue;
		children?: Snippet;
	}
	let { title, description, icon: Icon, class: className, children }: Props = $props();
</script>

<div
	class={[
		'flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-12 text-center',
		className
	]}
>
	{#if Icon}
		<div class="mb-4 rounded-full bg-muted p-3 text-muted-foreground">
			<Icon class="size-5" aria-hidden="true" />
		</div>
	{/if}
	<h3 class="text-sm font-semibold">{title}</h3>
	{#if description}
		<p class="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
	{/if}
	{#if children}
		<div class="mt-5 flex flex-wrap justify-center gap-2">{@render children()}</div>
	{/if}
</div>
