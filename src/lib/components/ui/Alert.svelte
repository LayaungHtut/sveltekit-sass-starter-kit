<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';
	import { CircleAlert, CircleCheck, Info, TriangleAlert } from '$lib/components/icons';

	type Variant = 'info' | 'success' | 'warning' | 'error';

	interface Props {
		variant?: Variant;
		title?: string;
		class?: ClassValue;
		/** Use "alert" for messages that appear in response to an action. */
		role?: 'alert' | 'status' | 'note';
		children?: Snippet;
		actions?: Snippet;
	}

	let {
		variant = 'info',
		title,
		class: className,
		role = 'note',
		children,
		actions
	}: Props = $props();

	const styles: Record<Variant, string> = {
		info: 'bg-primary-soft text-primary-soft-foreground',
		success: 'bg-success-soft text-success-soft-foreground',
		warning: 'bg-warning-soft text-warning-soft-foreground',
		error: 'bg-destructive-soft text-destructive-soft-foreground'
	};
	const Icon = $derived(
		{ info: Info, success: CircleCheck, warning: TriangleAlert, error: CircleAlert }[variant]
	);
</script>

<div {role} class={['flex gap-3 rounded-md px-4 py-3 text-sm', styles[variant], className]}>
	<Icon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
	<div class="min-w-0 flex-1 space-y-1">
		{#if title}<p class="font-semibold">{title}</p>{/if}
		{#if children}<div class="leading-relaxed">{@render children()}</div>{/if}
		{#if actions}<div class="pt-1">{@render actions()}</div>{/if}
	</div>
</div>
