<script lang="ts">
	import { page } from '$app/state';
	import { isActive, type NavItem } from './navigation';

	let { items, label }: { items: NavItem[]; label: string } = $props();
</script>

<nav
	aria-label={label}
	class="-mx-4 mb-6 overflow-x-auto border-b border-border px-4 sm:mx-0 sm:px-0"
>
	<ul class="flex gap-4">
		{#each items as item (item.href)}
			{@const active = isActive(item, page.url.pathname)}
			<li>
				<a
					href={item.href}
					aria-current={active ? 'page' : undefined}
					class={[
						'-mb-px flex items-center gap-2 border-b-2 px-1 py-2.5 text-sm whitespace-nowrap transition-colors',
						active
							? 'border-primary font-medium text-foreground'
							: 'border-transparent text-muted-foreground hover:text-foreground'
					]}
				>
					<item.icon class="size-4" />
					{item.label}
				</a>
			</li>
		{/each}
	</ul>
</nav>
