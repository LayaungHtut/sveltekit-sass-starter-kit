<script lang="ts">
	import { Monitor, Moon, Sun } from '$lib/components/icons';
	import { theme, type Theme } from '$lib/stores/theme.svelte';

	const options: { value: Theme; label: string; icon: typeof Sun }[] = [
		{ value: 'light', label: 'Light', icon: Sun },
		{ value: 'dark', label: 'Dark', icon: Moon },
		{ value: 'system', label: 'System', icon: Monitor }
	];
</script>

<div
	role="group"
	aria-label="Color theme"
	class="inline-flex items-center gap-0.5 rounded-md border border-border bg-muted p-0.5"
>
	{#each options as option (option.value)}
		{@const Icon = option.icon}
		<button
			type="button"
			aria-pressed={theme.current === option.value}
			title={option.label}
			class={[
				'rounded p-1 text-muted-foreground transition-colors hover:text-foreground',
				theme.current === option.value && 'bg-surface text-foreground shadow-xs'
			]}
			onclick={() => theme.set(option.value)}
		>
			<Icon class="size-3.5" aria-hidden="true" />
			<span class="sr-only">{option.label}</span>
		</button>
	{/each}
</div>
