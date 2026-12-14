<script lang="ts">
	import { enhance } from '$app/forms';
	import ProjectFields from '$lib/components/projects/ProjectFields.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();
	const create = new FormAction({ reset: false });
	const skip = new FormAction();
</script>

<Seo title="Your first project" noindex />

<h1 class="text-xl font-semibold tracking-tight">Create your first project</h1>
<p class="mt-2 text-sm text-muted-foreground">
	Projects in {data.organizationName} are shared with everyone you invite. This step is optional.
</p>

{#if data.canCreate}
	<form
		method="POST"
		action="?/create"
		use:enhance={create.enhance}
		class="mt-6 space-y-5"
		novalidate
	>
		<FormMessage message={form?.errors ? null : form?.message} />
		<ProjectFields values={form?.values ?? { name: 'My first project' }} errors={form?.errors} />
		<Button type="submit" class="w-full" loading={create.pending}>Create project and finish</Button>
	</form>
{/if}

<form method="POST" action="?/skip" use:enhance={skip.enhance} class="mt-3">
	<Button type="submit" variant="ghost" class="w-full" loading={skip.pending}>
		{data.canCreate ? 'Skip — go to the dashboard' : 'Go to the dashboard'}
	</Button>
</form>
