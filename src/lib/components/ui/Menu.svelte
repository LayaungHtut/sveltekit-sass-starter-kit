<script lang="ts" module>
	export interface MenuTriggerAttributes {
		popovertarget: string;
		'aria-haspopup': 'menu';
		'aria-expanded': boolean;
		'aria-controls': string;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';

	/**
	 * Dropdown menu built on the native Popover API (light-dismiss and Escape handled by the
	 * browser). Adds menu keyboard navigation: arrow keys, Home/End, and focus return.
	 * Items are elements with role="menuitem" (links, buttons, or buttons inside forms).
	 */
	interface Props {
		label: string;
		align?: 'start' | 'end';
		placement?: 'bottom' | 'top';
		class?: ClassValue;
		trigger: Snippet<[MenuTriggerAttributes]>;
		children: Snippet;
	}

	let {
		label,
		align = 'start',
		placement = 'bottom',
		class: className,
		trigger,
		children
	}: Props = $props();

	const id = $props.id();
	let menu: HTMLElement | undefined = $state();
	let open = $state(false);

	function triggerElement(): HTMLElement | null {
		return document.querySelector(`[popovertarget="${id}"]`);
	}

	function items(): HTMLElement[] {
		return menu ? [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')] : [];
	}

	function position() {
		const anchor = triggerElement();
		if (!anchor || !menu) return;
		const rect = anchor.getBoundingClientRect();
		const gap = 6;
		menu.style.top = placement === 'bottom' ? `${rect.bottom + gap}px` : 'auto';
		menu.style.bottom = placement === 'top' ? `${window.innerHeight - rect.top + gap}px` : 'auto';
		menu.style.left = align === 'start' ? `${Math.max(8, rect.left)}px` : 'auto';
		menu.style.right =
			align === 'end' ? `${Math.max(8, window.innerWidth - rect.right)}px` : 'auto';
	}

	function onbeforetoggle(event: ToggleEvent) {
		if (event.newState === 'open') position();
	}

	function ontoggle(event: ToggleEvent) {
		open = event.newState === 'open';
		if (open) items()[0]?.focus();
	}

	function onkeydown(event: KeyboardEvent) {
		const list = items();
		if (list.length === 0) return;
		const index = list.indexOf(document.activeElement as HTMLElement);
		const move = (next: number) => {
			event.preventDefault();
			list[(next + list.length) % list.length].focus();
		};
		if (event.key === 'ArrowDown') move(index + 1);
		else if (event.key === 'ArrowUp') move(index - 1);
		else if (event.key === 'Home') move(0);
		else if (event.key === 'End') move(list.length - 1);
		else if (event.key === 'Tab') menu?.hidePopover();
	}

	function onclick(event: MouseEvent) {
		// Close after choosing an item (links navigate client-side, so the popover would stay open).
		if ((event.target as HTMLElement).closest('[role="menuitem"]')) {
			menu?.hidePopover();
			triggerElement()?.focus();
		}
	}
</script>

{@render trigger({
	popovertarget: id,
	'aria-haspopup': 'menu',
	'aria-expanded': open,
	'aria-controls': id
})}

<div
	{id}
	bind:this={menu}
	popover="auto"
	role="menu"
	tabindex="-1"
	aria-label={label}
	{onbeforetoggle}
	{ontoggle}
	{onkeydown}
	{onclick}
	class={[
		'fixed m-0 min-w-52 rounded-lg border border-border bg-surface-raised p-1 text-sm text-foreground shadow-lg',
		className
	]}
>
	{@render children()}
</div>

<style>
	/* Shared item styling for anything placed inside a menu. */
	[role='menu'] :global([role='menuitem']) {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 0.5rem;
		border-radius: 0.375rem;
		padding: 0.4rem 0.6rem;
		text-align: left;
		color: var(--foreground);
		text-decoration: none;
		cursor: pointer;
	}
	[role='menu'] :global([role='menuitem']:hover),
	[role='menu'] :global([role='menuitem']:focus-visible) {
		background: var(--accent);
		outline: none;
	}
	[role='menu'] :global([role='menuitem'] svg) {
		width: 1rem;
		height: 1rem;
		flex-shrink: 0;
		color: var(--muted-foreground);
	}
	[role='menu'] :global([role='separator']) {
		margin: 0.25rem -0.25rem;
		border-top: 1px solid var(--border);
	}
</style>
