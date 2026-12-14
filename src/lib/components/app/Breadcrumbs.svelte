<script lang="ts" module>
	import type { ResolvedPathname } from '$app/types';

	export interface Crumb {
		label: string;
		href?: ResolvedPathname;
	}
</script>

<script lang="ts">
	import { ChevronRight } from '$lib/components/icons';

	let { items }: { items: Crumb[] } = $props();
</script>

{#if items.length > 0}
	<nav aria-label="Breadcrumb" class="min-w-0">
		<ol class="flex min-w-0 items-center gap-1.5 text-sm">
			{#each items as item, index (index)}
				{@const last = index === items.length - 1}
				<li class={['flex min-w-0 items-center gap-1.5', !last && 'hidden sm:flex']}>
					{#if index > 0}
						<ChevronRight
							class="size-3.5 shrink-0 text-muted-foreground max-sm:hidden"
							aria-hidden="true"
						/>
					{/if}
					{#if item.href && !last}
						<a href={item.href} class="truncate text-muted-foreground hover:text-foreground"
							>{item.label}</a
						>
					{:else}
						<span class="truncate font-medium" aria-current={last ? 'page' : undefined}
							>{item.label}</span
						>
					{/if}
				</li>
			{/each}
		</ol>
	</nav>
{/if}
