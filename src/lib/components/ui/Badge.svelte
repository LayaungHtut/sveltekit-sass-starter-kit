<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';

	type Variant = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
	let {
		variant = 'neutral',
		class: className,
		children
	}: { variant?: Variant; class?: ClassValue; children: Snippet } = $props();

	const styles: Record<Variant, string> = {
		neutral: 'bg-muted text-muted-foreground',
		primary: 'bg-primary-soft text-primary-soft-foreground',
		success: 'bg-success-soft text-success-soft-foreground',
		warning: 'bg-warning-soft text-warning-soft-foreground',
		danger: 'bg-destructive-soft text-destructive-soft-foreground'
	};
</script>

<span
	class={[
		'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap',
		styles[variant],
		className
	]}
>
	{@render children()}
</span>
