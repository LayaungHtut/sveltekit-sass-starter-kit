<script lang="ts">
	import { resolve } from '$app/paths';
	import Seo from '$lib/components/Seo.svelte';
	import { brand } from '$lib/config/brand';

	let { data } = $props();
</script>

<Seo
	title="Documentation"
	description="Guides for installing, understanding, customizing and deploying {brand.fullName}."
/>

<p class="text-sm font-semibold text-primary">{brand.fullName}</p>
<h1 class="mt-2 text-3xl font-semibold tracking-tight">Documentation</h1>
<p class="mt-3 max-w-2xl text-muted-foreground">
	Everything you need to go from “I just downloaded this” to your own SaaS. These pages are
	generated from the
	<code class="font-mono text-sm">docs/</code> folder in the repository.
</p>

{#each data.sections as section (section.title)}
	<section class="mt-10">
		<h2 class="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
			{section.title}
		</h2>
		<ul class="mt-4 grid gap-3 sm:grid-cols-2">
			{#each section.docs as doc (doc.slug)}
				<li>
					<a
						href={resolve(`/docs/${doc.slug}`)}
						class="block h-full rounded-lg border border-border p-4 transition-colors hover:border-primary/50 hover:bg-accent/40"
					>
						<p class="font-medium">{doc.title}</p>
						<p class="mt-1 line-clamp-2 text-sm text-muted-foreground">{doc.description}</p>
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/each}
