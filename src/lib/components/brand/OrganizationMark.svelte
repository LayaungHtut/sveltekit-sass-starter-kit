<script lang="ts">
	import type { ClassValue } from 'svelte/elements';
	import { brand } from '$lib/config/brand';

	/**
	 * The owner's logo mark (`brand.organization.logo`). Decorative by default: the surrounding
	 * text names the organization. In dark mode it sits on a light tile because the mark's navy
	 * body would disappear on a dark background.
	 */
	let { class: className, alt = '' }: { class?: ClassValue; alt?: string } = $props();

	const org = brand.organization;
</script>

{#if org?.logo}
	<img
		src={org.logo.src}
		width={org.logo.width}
		height={org.logo.height}
		{alt}
		loading="lazy"
		decoding="async"
		class={['shrink-0 rounded-md object-contain dark:bg-white dark:p-1', className]}
	/>
{/if}
