<script lang="ts">
	import type { ClassValue } from 'svelte/elements';
	import { initials } from '$lib/utils/format';

	interface Props {
		name: string;
		/** Image URL; initials are shown when absent. */
		src?: string | null;
		size?: 'xs' | 'sm' | 'md' | 'lg';
		class?: ClassValue;
	}
	let { name, src = null, size = 'sm', class: className }: Props = $props();

	const sizes = {
		xs: 'size-5 text-[10px]',
		sm: 'size-7 text-xs',
		md: 'size-9 text-sm',
		lg: 'size-16 text-xl'
	};

	// A stable hue per name keeps initials avatars distinguishable.
	const hue = $derived([...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360);
</script>

{#if src}
	<img
		{src}
		alt=""
		class={['shrink-0 rounded-full bg-muted object-cover', sizes[size], className]}
		loading="lazy"
	/>
{:else}
	<span
		aria-hidden="true"
		class={[
			'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
			sizes[size],
			className
		]}
		style:background-color="oklch(0.55 0.12 {hue})"
	>
		{initials(name)}
	</span>
{/if}
