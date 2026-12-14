<script lang="ts">
	import { enhance } from '$app/forms';
	import OrganizationFields from '$lib/components/app/OrganizationFields.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();
	const create = new FormAction({ reset: false });
	const urlPrefix = $derived(`${data.appUrl.replace(/^https?:\/\//, '')}/app/`);
</script>

<Seo title="New organization" noindex />

<div class="max-w-xl">
	<PageHeader
		title="Create an organization"
		description="Organizations keep projects, members, API keys and billing separate. You’ll be its owner."
	/>
	<form
		method="POST"
		use:enhance={create.enhance}
		class="space-y-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
		novalidate
	>
		<FormMessage message={form?.errors ? null : form?.message} />
		<OrganizationFields values={form?.values} errors={form?.errors} {urlPrefix} />
		<div class="flex justify-end border-t border-border pt-5">
			<Button type="submit" loading={create.pending}>Create organization</Button>
		</div>
	</form>
</div>
