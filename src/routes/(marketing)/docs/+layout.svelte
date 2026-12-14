<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	let { data, children } = $props();
	const currentSlug = $derived(page.params.slug ?? null);
</script>

<div class="mx-auto flex max-w-6xl gap-10 px-4 py-10 sm:px-6">
	<nav aria-label="Documentation" class="hidden w-56 shrink-0 lg:block">
		<div class="sticky top-24 max-h-[calc(100dvh-8rem)] space-y-6 overflow-y-auto pb-8">
			<a href={resolve('/docs')} class="text-sm font-semibold">Documentation</a>
			{#each data.docsNav as section (section.title)}
				<div>
					<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
						{section.title}
					</p>
					<ul class="mt-2 space-y-0.5 border-l border-border">
						{#each section.docs as doc (doc.slug)}
							{@const active = doc.slug === currentSlug}
							<li>
								<a
									href={resolve(`/docs/${doc.slug}`)}
									aria-current={active ? 'page' : undefined}
									class={[
										'-ml-px block border-l px-3 py-1 text-sm',
										active
											? 'border-primary font-medium text-foreground'
											: 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
									]}>{doc.title}</a
								>
							</li>
						{/each}
					</ul>
				</div>
			{/each}
		</div>
	</nav>
	<div class="min-w-0 flex-1">{@render children()}</div>
</div>
