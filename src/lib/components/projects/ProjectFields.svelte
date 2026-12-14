<script lang="ts">
	import FormField from '$lib/components/ui/FormField.svelte';
	import TextField from '$lib/components/ui/TextField.svelte';

	interface Props {
		values: { name?: string; description?: string };
		errors?: Record<string, string[] | undefined>;
		disabled?: boolean;
	}
	let { values, errors, disabled = false }: Props = $props();
</script>

<TextField
	label="Name"
	name="name"
	required
	maxlength={120}
	value={values.name ?? ''}
	errors={errors?.name}
	{disabled}
/>
<FormField
	label="Description"
	id="description"
	optional
	hint="What is this project about? Up to 2000 characters."
	errors={errors?.description}
>
	{#snippet children(attrs)}
		<textarea
			class="input min-h-28"
			name="description"
			maxlength="2000"
			rows="4"
			{disabled}
			{...attrs}>{values.description ?? ''}</textarea
		>
	{/snippet}
</FormField>
