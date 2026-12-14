<script lang="ts">
	import Seo from '$lib/components/Seo.svelte';
	import { brand } from '$lib/config/brand';

	let { data } = $props();
</script>

<Seo title={data.title} description={data.description} type="article" />

<div class="flex gap-10">
	<article class="min-w-0 flex-1">
		<p class="text-sm font-medium text-muted-foreground">{brand.fullName} documentation</p>
		<h1 class="mt-2 text-3xl font-semibold tracking-tight">{data.title}</h1>
		<div class="doc-prose prose mt-6 max-w-none prose-slate dark:prose-invert">
			<!-- Trusted content: Markdown from the repository's docs/ folder, rendered at build time. -->
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html data.html}
		</div>
	</article>
	{#if data.headings.length > 2}
		<nav aria-label="On this page" class="hidden w-52 shrink-0 xl:block">
			<div class="sticky top-24 space-y-2 text-sm">
				<p class="font-medium">On this page</p>
				<ul class="space-y-1.5">
					{#each data.headings as heading (heading.id)}
						<li>
							<a href="#{heading.id}" class="text-muted-foreground hover:text-foreground"
								>{heading.text}</a
							>
						</li>
					{/each}
				</ul>
			</div>
		</nav>
	{/if}
</div>

<style>
	.doc-prose :global(a) {
		color: var(--primary);
		text-decoration-thickness: 1px;
		text-underline-offset: 2px;
	}
	.doc-prose :global(.heading-anchor) {
		color: inherit;
		text-decoration: none;
	}
	.doc-prose :global(.heading-anchor:hover) {
		text-decoration: underline;
	}
	.doc-prose :global(code:not(pre code)) {
		border-radius: 0.25rem;
		background: var(--muted);
		padding: 0.1rem 0.3rem;
		font-weight: 500;
	}
	.doc-prose :global(code:not(pre code)) {
		overflow-wrap: anywhere;
	}
	.doc-prose :global(code:not(pre code))::before,
	.doc-prose :global(code:not(pre code))::after {
		content: none;
	}
	.doc-prose :global(pre) {
		border: 1px solid var(--border);
		background: var(--muted);
		color: var(--foreground);
	}
	.doc-prose :global(table) {
		display: block;
		overflow-x: auto;
	}
</style>
