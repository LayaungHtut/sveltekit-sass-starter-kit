<script lang="ts" module>
	export type ButtonVariant =
		| 'primary'
		| 'secondary'
		| 'outline'
		| 'ghost'
		| 'subtle'
		| 'destructive'
		| 'danger'
		| 'danger-ghost';
	export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm';

	const base =
		'inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-colors select-none disabled:pointer-events-none disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0';

	const variants: Record<ButtonVariant, string> = {
		primary: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover',
		secondary: 'bg-muted text-foreground hover:bg-accent',
		outline: 'border border-input bg-surface text-foreground shadow-xs hover:bg-accent',
		ghost: 'text-foreground hover:bg-accent',
		/** Low-emphasis ghost button, e.g. secondary row actions. */
		subtle: 'text-muted-foreground hover:bg-accent hover:text-foreground',
		destructive: 'bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive-hover',
		/** Outline button for destructive actions that open a confirmation. */
		danger: 'border border-input bg-surface text-destructive shadow-xs hover:bg-destructive-soft',
		'danger-ghost': 'text-destructive hover:bg-destructive-soft'
	};

	const sizes: Record<ButtonSize, string> = {
		sm: 'h-8 px-3 text-sm',
		md: 'h-9 px-4 text-sm',
		lg: 'h-11 px-6 text-base',
		icon: 'size-9',
		'icon-sm': 'size-8'
	};

	/** Button styling for elements that cannot use the component (e.g. `<summary>`). */
	export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
		return `${base} ${variants[variant]} ${sizes[size]}`;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import type { ResolvedPathname } from '$app/types';
	import { LoaderCircle } from '$lib/components/icons';

	/**
	 * Renders an <a> when `href` is set (links must be typed via `resolve()`), otherwise a
	 * <button>. Buttons default to type="button"; pass type="submit" for form submits.
	 */
	type Props = HTMLAttributes<HTMLElement> & {
		variant?: ButtonVariant;
		size?: ButtonSize;
		children?: Snippet;
		href?: ResolvedPathname;
		download?: boolean | string;
		rel?: string;
		target?: string;
		type?: 'button' | 'submit' | 'reset';
		disabled?: boolean;
		/** Shows a spinner and disables the button while an action is running. */
		loading?: boolean;
		form?: string;
		formaction?: string;
		name?: string;
		value?: string;
	};

	let {
		variant = 'primary',
		size = 'md',
		class: className,
		children,
		href,
		download,
		rel,
		target,
		type = 'button',
		disabled = false,
		loading = false,
		form,
		formaction,
		name,
		value,
		...rest
	}: Props = $props();
</script>

{#if href !== undefined}
	<a {href} {download} {rel} {target} class={[buttonClass(variant, size), className]} {...rest}>
		{@render children?.()}
	</a>
{:else}
	<button
		{type}
		{form}
		{formaction}
		{name}
		{value}
		class={[buttonClass(variant, size), className]}
		disabled={disabled || loading}
		aria-busy={loading || undefined}
		{...rest}
	>
		{#if loading}
			<LoaderCircle class="animate-spin" aria-hidden="true" />
		{/if}
		{@render children?.()}
	</button>
{/if}
