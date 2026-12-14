<script lang="ts">
	import type { ClassValue } from 'svelte/elements';
	let { class: className }: { class?: ClassValue } = $props();
</script>

<div aria-hidden="true" class={['animate-pulse rounded-md bg-muted', className]}></div>
