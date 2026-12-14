<script lang="ts">
	import { page } from '$app/state';
	import { brand } from '$lib/config/brand';

	/**
	 * Page metadata: title, description, canonical URL, Open Graph and Twitter/X cards.
	 * App pages pass `noindex` so they never show up in search results.
	 */
	interface Props {
		title?: string;
		description?: string;
		noindex?: boolean;
		type?: 'website' | 'article';
	}
	let {
		title,
		description = brand.description,
		noindex = false,
		type = 'website'
	}: Props = $props();

	const fullTitle = $derived(
		title ? `${title} · ${brand.name}` : `${brand.fullName} — ${brand.tagline}`
	);
	const canonical = $derived(`${page.url.origin}${page.url.pathname}`);
	const image = $derived(`${page.url.origin}${brand.ogImage}`);
</script>

<svelte:head>
	<title>{fullTitle}</title>
	<meta name="description" content={description} />
	{#if noindex}
		<meta name="robots" content="noindex, nofollow" />
	{:else}
		<link rel="canonical" href={canonical} />
		<meta property="og:type" content={type} />
		{#if brand.organization}<meta name="author" content={brand.organization.name} />{/if}
		<meta property="og:site_name" content={brand.fullName} />
		<meta property="og:title" content={title ?? brand.name} />
		<meta property="og:description" content={description} />
		<meta property="og:url" content={canonical} />
		<meta property="og:image" content={image} />
		<meta name="twitter:card" content="summary_large_image" />
		<meta name="twitter:title" content={title ?? brand.name} />
		<meta name="twitter:description" content={description} />
		<meta name="twitter:image" content={image} />
		{#if brand.social.x}<meta name="twitter:site" content={brand.social.x} />{/if}
	{/if}
</svelte:head>
