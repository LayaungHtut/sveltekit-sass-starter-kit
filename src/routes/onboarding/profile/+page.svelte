<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Seo from '$lib/components/Seo.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import TextField from '$lib/components/ui/TextField.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();
	const save = new FormAction({ reset: false });
</script>

<Seo title="Your profile" noindex />

<h1 class="text-xl font-semibold tracking-tight">How should teammates see you?</h1>
<p class="mt-2 text-sm text-muted-foreground">
	Your name appears on projects, invitations and the audit log. You can add a photo later in
	settings.
</p>

<form method="POST" use:enhance={save.enhance} class="mt-6 space-y-5" novalidate>
	<TextField
		label="Full name"
		name="name"
		autocomplete="name"
		required
		maxlength={80}
		value={form?.values?.name ?? data.user.name}
		errors={form?.errors?.name}
	/>
	<div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
		<Button variant="ghost" href={resolve('/onboarding/project')}>Skip</Button>
		<Button type="submit" loading={save.pending}>Save and continue</Button>
	</div>
</form>
