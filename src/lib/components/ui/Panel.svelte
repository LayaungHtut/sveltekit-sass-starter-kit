<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';

	/** A titled section, used for settings groups and dashboard blocks. */
	interface Props {
		title?: string;
		description?: string;
		tone?: 'default' | 'danger';
		class?: ClassValue;
		headerActions?: Snippet;
		children: Snippet;
		footer?: Snippet;
	}
	let {
		title,
		description,
		tone = 'default',
		class: className,
		headerActions,
		children,
		footer
	}: Props = $props();
	const headingId = $props.id();
</script>

<section
	aria-labelledby={title ? headingId : undefined}
	class={[
		'rounded-lg border bg-surface',
		tone === 'danger' ? 'border-destructive/40' : 'border-border',
		className
	]}
>
	{#if title}
		<div class="flex items-start justify-between gap-4 px-5 pt-5">
			<div class="space-y-1">
				<h2
					id={headingId}
					class={['text-sm font-semibold', tone === 'danger' && 'text-destructive']}
				>
					{title}
				</h2>
				{#if description}<p class="text-sm text-muted-foreground">{description}</p>{/if}
			</div>
			{@render headerActions?.()}
		</div>
	{/if}
	<div class="p-5">{@render children()}</div>
	{#if footer}
		<div
			class="flex flex-wrap items-center justify-end gap-2 rounded-b-lg border-t border-border bg-muted/40 px-5 py-3"
		>
			{@render footer()}
		</div>
	{/if}
</section>
