<script lang="ts">
	import type { ClassValue } from 'svelte/elements';
	import { brand } from '$lib/config/brand';

	/**
	 * Product logo: mark + wordmark, optionally followed by the owner ("by YOUTHs").
	 * Replace the SVG with your own mark (and static/favicon.svg). The gradient runs from the
	 * product's primary indigo into the blue of the YOUTHs mark.
	 */
	let {
		class: className,
		showName = true,
		byline = false
	}: { class?: ClassValue; showName?: boolean; byline?: boolean } = $props();

	// Unique per instance: several logos can be on one page (header, footer).
	const gradientId = $props.id();
</script>

<span class={['inline-flex items-center gap-2 font-semibold tracking-tight', className]}>
	<svg viewBox="0 0 32 32" class="size-7 shrink-0" aria-hidden="true">
		<defs>
			<linearGradient id="{gradientId}-bg" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="#4f46e5" />
				<stop offset="1" stop-color="#1d6fb8" />
			</linearGradient>
		</defs>
		<rect width="32" height="32" rx="7" fill="url(#{gradientId}-bg)" />
		<path d="M9 12.5 16 9l7 3.5-7 3.5-7-3.5Z" fill="#fff" fill-opacity="0.95" />
		<path
			d="m9 16.5 7 3.5 7-3.5M9 20.5l7 3.5 7-3.5"
			fill="none"
			stroke="#fff"
			stroke-width="1.8"
			stroke-linecap="round"
			stroke-linejoin="round"
			stroke-opacity="0.8"
		/>
	</svg>
	{#if showName}
		<span class="text-[15px]">{brand.name}</span>
		{#if byline && brand.organization}
			<span class="text-xs font-medium text-muted-foreground">by {brand.organization.name}</span>
		{/if}
	{/if}
</span>
