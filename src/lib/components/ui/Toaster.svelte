<script lang="ts">
	import { fly } from 'svelte/transition';
	import { CircleAlert, CircleCheck, Info, X } from '$lib/components/icons';
	import { toasts } from '$lib/stores/toast.svelte';

	const icons = { success: CircleCheck, error: CircleAlert, info: Info };
	const tones = {
		success: 'text-success-soft-foreground',
		error: 'text-destructive',
		info: 'text-primary'
	};
</script>

<!-- Polite live region: screen readers announce toasts without interrupting. -->
<div
	aria-live="polite"
	aria-relevant="additions"
	class="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2 sm:left-auto sm:w-96"
>
	{#each toasts.items as toast (toast.id)}
		{@const Icon = icons[toast.type]}
		<div
			transition:fly={{ y: 12, duration: 180 }}
			role={toast.type === 'error' ? 'alert' : 'status'}
			class="pointer-events-auto flex w-full items-start gap-3 rounded-lg border border-border bg-surface-raised px-4 py-3 text-sm shadow-lg"
		>
			<Icon class={['mt-0.5 size-4 shrink-0', tones[toast.type]]} aria-hidden="true" />
			<p class="flex-1 leading-relaxed">{toast.message}</p>
			<button
				type="button"
				class="-m-1 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
				onclick={() => toasts.dismiss(toast.id)}
			>
				<X class="size-4" aria-hidden="true" />
				<span class="sr-only">Dismiss notification</span>
			</button>
		</div>
	{/each}
</div>
