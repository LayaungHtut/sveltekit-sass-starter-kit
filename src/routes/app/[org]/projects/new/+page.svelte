<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import ProjectFields from '$lib/components/projects/ProjectFields.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();
	const create = new FormAction({ reset: false });
</script>

<Seo title="New project · {data.organization.name}" noindex />

<div class="max-w-2xl">
	<PageHeader
		title="New project"
		description="Projects are shared with everyone in {data.organization.name}."
	/>

	<form
		method="POST"
		use:enhance={create.enhance}
		class="space-y-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
		novalidate
	>
		<FormMessage message={form?.errors ? null : form?.message} />
		<ProjectFields values={form?.values ?? {}} errors={form?.errors} />
		<div class="flex justify-end gap-2 border-t border-border pt-5">
			<Button
				variant="ghost"
				href={resolve('/app/[org]/projects', { org: data.organization.slug })}
			>
				Cancel
			</Button>
			<Button type="submit" loading={create.pending}>Create project</Button>
		</div>
	</form>
</div>
