<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { X } from '$lib/components/icons';

	interface Props {
		open: boolean;
		title: string;
		description?: string;
		size?: 'sm' | 'md' | 'lg';
		/** Hide the × button (e.g. while a request is in flight). */
		dismissible?: boolean;
		children: Snippet;
		footer?: Snippet;
	}

	let {
		open = $bindable(false),
		title,
		description,
		size = 'md',
		dismissible = true,
		children,
		footer
	}: Props = $props();

	let dialog: HTMLDialogElement | undefined = $state();
	const titleId = $props.id();
	const descriptionId = `${titleId}-description`;

	// Native <dialog> gives us focus trapping, Escape to close and inert background for free.
	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	});

	/** Clicking the backdrop (the dialog element itself, outside the panel) closes it. */
	const closeOnBackdrop: Attachment<HTMLDialogElement> = (node) => {
		const onClick = (event: MouseEvent) => {
			if (event.target === node && dismissible) open = false;
		};
		node.addEventListener('click', onClick);
		return () => node.removeEventListener('click', onClick);
	};

	const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' };
</script>

<dialog
	bind:this={dialog}
	{@attach closeOnBackdrop}
	onclose={() => (open = false)}
	oncancel={(event) => {
		if (!dismissible) event.preventDefault();
	}}
	aria-labelledby={titleId}
	aria-describedby={description ? descriptionId : undefined}
	class={[
		'm-auto w-[calc(100%-2rem)] rounded-lg border border-border bg-surface-raised p-0 text-foreground shadow-xl',
		widths[size]
	]}
>
	<div class="p-6">
		<div class="flex items-start justify-between gap-4">
			<div class="space-y-1">
				<h2 id={titleId} class="text-base font-semibold">{title}</h2>
				{#if description}
					<p id={descriptionId} class="text-sm text-muted-foreground">{description}</p>
				{/if}
			</div>
			{#if dismissible}
				<button
					type="button"
					class="-m-1 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
					onclick={() => (open = false)}
				>
					<X class="size-4" aria-hidden="true" />
					<span class="sr-only">Close</span>
				</button>
			{/if}
		</div>
		<div class="mt-4">{@render children()}</div>
	</div>
	{#if footer}
		<div
			class="flex flex-col-reverse gap-2 rounded-b-lg border-t border-border bg-muted/50 px-6 py-3 sm:flex-row sm:justify-end"
		>
			{@render footer()}
		</div>
	{/if}
</dialog>
