<script lang="ts" module>
	/** Attributes the field passes to its control so label, hint and error are announced. */
	export interface ControlAttributes {
		id: string;
		'aria-describedby': string | undefined;
		'aria-invalid': 'true' | undefined;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';

	interface Props {
		label: string;
		id: string;
		errors?: string[];
		hint?: string;
		optional?: boolean;
		class?: ClassValue;
		/** Rendered next to the label, e.g. a "Forgot password?" link. */
		labelAside?: Snippet;
		children: Snippet<[ControlAttributes]>;
	}

	let {
		label,
		id,
		errors,
		hint,
		optional = false,
		class: className,
		labelAside,
		children
	}: Props = $props();

	const hintId = $derived(hint ? `${id}-hint` : undefined);
	const errorId = $derived(errors?.length ? `${id}-error` : undefined);
	const describedBy = $derived([hintId, errorId].filter(Boolean).join(' ') || undefined);
</script>

<div class={['space-y-1.5', className]}>
	<div class="flex items-baseline justify-between gap-2">
		<label for={id} class="text-sm font-medium text-foreground">
			{label}
			{#if optional}<span class="font-normal text-muted-foreground">(optional)</span>{/if}
		</label>
		{@render labelAside?.()}
	</div>
	{@render children({
		id,
		'aria-describedby': describedBy,
		'aria-invalid': errors?.length ? 'true' : undefined
	})}
	{#if hint}
		<p id={hintId} class="text-xs text-muted-foreground">{hint}</p>
	{/if}
	{#if errors?.length}
		<p id={errorId} class="text-xs font-medium text-destructive">{errors[0]}</p>
	{/if}
</div>
