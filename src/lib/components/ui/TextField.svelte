<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue, HTMLInputAttributes } from 'svelte/elements';
	import FormField from './FormField.svelte';

	type Props = Omit<HTMLInputAttributes, 'class' | 'id' | 'name'> & {
		label: string;
		name: string;
		id?: string;
		errors?: string[];
		hint?: string;
		optional?: boolean;
		class?: ClassValue;
		labelAside?: Snippet;
		value?: string | null;
	};

	let {
		label,
		name,
		id = name,
		errors,
		hint,
		optional = false,
		class: className,
		labelAside,
		value = $bindable(''),
		...rest
	}: Props = $props();
</script>

<FormField {label} {id} {errors} {hint} {optional} {labelAside} class={className}>
	{#snippet children(attrs)}
		<input class="input" {name} bind:value {...attrs} {...rest} />
	{/snippet}
</FormField>
