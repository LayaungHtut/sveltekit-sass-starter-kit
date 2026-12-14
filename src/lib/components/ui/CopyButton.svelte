<script lang="ts">
	import { Check, Copy } from '$lib/components/icons';
	import { toasts } from '$lib/stores/toast.svelte';

	let { value, label = 'Copy' }: { value: string; label?: string } = $props();
	let copied = $state(false);

	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			toasts.error('Could not access the clipboard. Select the text and copy it manually.');
		}
	}
</script>

<button
	type="button"
	onclick={copy}
	class="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-surface px-2.5 text-xs font-medium hover:bg-accent"
>
	{#if copied}
		<Check class="size-3.5 text-success-soft-foreground" aria-hidden="true" /> Copied
	{:else}
		<Copy class="size-3.5" aria-hidden="true" />
		{label}
	{/if}
</button>
