<script lang="ts">
	import FormField from '$lib/components/ui/FormField.svelte';
	import TextField from '$lib/components/ui/TextField.svelte';
	import { slugify } from '$lib/utils/slug';

	interface Props {
		values?: Record<string, string>;
		errors?: Record<string, string[] | undefined>;
		defaultName?: string;
		urlPrefix: string;
	}
	let { values = {}, errors, defaultName = '', urlPrefix }: Props = $props();

	let name = $derived(values.name ?? defaultName);
	// Shown as a placeholder: leaving the field empty lets the server pick a unique URL.
	const suggestedSlug = $derived(slugify(name) || 'your-organization');
</script>

<TextField
	label="Organization name"
	name="name"
	required
	maxlength={64}
	autocomplete="organization"
	bind:value={name}
	errors={errors?.name}
/>
<FormField
	label="URL"
	id="slug"
	optional
	hint="Lowercase letters, numbers and hyphens. Leave empty to use a URL based on the name."
	errors={errors?.slug}
>
	{#snippet children(attrs)}
		<div class="flex rounded-md shadow-xs">
			<span
				class="inline-flex items-center rounded-l-md border border-r-0 border-input bg-muted px-3 text-sm text-muted-foreground"
				>{urlPrefix}</span
			>
			<input
				class="input rounded-l-none shadow-none"
				name="slug"
				maxlength="48"
				value={values.slug ?? ''}
				placeholder={suggestedSlug}
				{...attrs}
			/>
		</div>
	{/snippet}
</FormField>
