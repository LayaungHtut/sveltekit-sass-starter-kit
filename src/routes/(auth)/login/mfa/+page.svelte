<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import AuthCard from '$lib/components/auth/AuthCard.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import TextField from '$lib/components/ui/TextField.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();
	const action = new FormAction();
	const errors = $derived(form?.errors);
</script>

<Seo title="Two-factor verification" noindex />

<AuthCard
	title="Two-factor verification"
	description="Enter the 6-digit code from your authenticator app or one of your recovery codes."
>
	<form method="POST" use:enhance={action.enhance} class="space-y-4" novalidate>
		<input type="hidden" name="redirectTo" value={data.redirectTo} />
		<FormMessage message={errors ? null : form?.message} />
		<TextField
			label="Authentication code"
			name="code"
			autocomplete="one-time-code"
			inputmode="text"
			placeholder="123456 or ABCD-EFGH"
			required
			errors={errors?.code}
		/>
		<Button type="submit" class="w-full" loading={action.pending}>Verify and sign in</Button>
	</form>

	{#snippet footer()}
		<a href={resolve('/login')} class="text-primary hover:underline">Back to sign in</a>
	{/snippet}
</AuthCard>
