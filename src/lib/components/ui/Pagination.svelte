<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { ChevronLeft, ChevronRight } from '$lib/components/icons';
	import { pageWindow } from '$lib/utils/pagination';

	interface Props {
		page: number;
		pageCount: number;
		total: number;
		pageSize: number;
		/** Builds the link for a page number (keeps the other query parameters). */
		href: (page: number) => ResolvedPathname;
		label?: string;
	}
	let { page, pageCount, total, pageSize, href, label = 'Pagination' }: Props = $props();

	const first = $derived(total === 0 ? 0 : (page - 1) * pageSize + 1);
	const last = $derived(Math.min(total, page * pageSize));
	const pages = $derived(pageWindow(page, pageCount));
	const itemClass =
		'inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm hover:bg-accent';
</script>

{#if total > 0}
	<nav aria-label={label} class="flex flex-col items-center justify-between gap-3 sm:flex-row">
		<p class="text-sm text-muted-foreground">
			Showing <span class="font-medium text-foreground">{first}–{last}</span> of
			<span class="font-medium text-foreground">{total}</span>
		</p>
		{#if pageCount > 1}
			<ul class="flex items-center gap-1">
				<li>
					{#if page > 1}
						<a class={itemClass} href={href(page - 1)} rel="prev">
							<ChevronLeft class="size-4" aria-hidden="true" /><span class="sr-only"
								>Previous page</span
							>
						</a>
					{:else}
						<span class={[itemClass, 'pointer-events-none opacity-40']} aria-hidden="true">
							<ChevronLeft class="size-4" />
						</span>
					{/if}
				</li>
				{#each pages as item, index (item ?? `gap-${index}`)}
					<li class={item === null ? '' : 'hidden sm:block'}>
						{#if item === null}
							<span class="px-1 text-muted-foreground" aria-hidden="true">…</span>
						{:else if item === page}
							<span
								class={[itemClass, 'bg-primary-soft font-medium text-primary-soft-foreground']}
								aria-current="page">{item}</span
							>
						{:else}
							<a class={itemClass} href={href(item)}><span class="sr-only">Page</span> {item}</a>
						{/if}
					</li>
				{/each}
				<li>
					{#if page < pageCount}
						<a class={itemClass} href={href(page + 1)} rel="next">
							<ChevronRight class="size-4" aria-hidden="true" /><span class="sr-only"
								>Next page</span
							>
						</a>
					{:else}
						<span class={[itemClass, 'pointer-events-none opacity-40']} aria-hidden="true">
							<ChevronRight class="size-4" />
						</span>
					{/if}
				</li>
			</ul>
		{/if}
	</nav>
{/if}
