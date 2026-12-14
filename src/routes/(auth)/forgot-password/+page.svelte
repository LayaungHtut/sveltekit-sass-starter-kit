<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import AuthCard from '$lib/components/auth/AuthCard.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import Alert from '$lib/components/ui/Alert.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import TextField from '$lib/components/ui/TextField.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();
	const submit = new FormAction({ reset: false });
</script>

<Seo title="Reset your password" />

<AuthCard
	title="Reset your password"
	description="Enter the email you signed up with and we’ll send you a link to choose a new password."
>
	{#if form && 'sent' in form && form.sent}
		<Alert variant="success" role="status" title="Check your inbox">
			If an account exists for <strong>{form.email}</strong>, a reset link is on its way. The link
			expires in 1 hour.
		</Alert>
		{#if data.mailbox}
			<p class="mt-4 text-sm text-muted-foreground">
				Development: emails are stored locally. Open the
				<a href={resolve('/dev/mailbox')} class="font-medium text-primary hover:underline"
					>dev mailbox</a
				>.
			</p>
		{/if}
	{:else}
		<form method="POST" use:enhance={submit.enhance} class="space-y-4" novalidate>
			<FormMessage message={form?.message} />
			<TextField
				label="Email"
				name="email"
				type="email"
				autocomplete="email"
				required
				value={form?.values?.email ?? ''}
				errors={form?.errors?.email}
			/>
			<Button type="submit" class="w-full" loading={submit.pending}>Send reset link</Button>
		</form>
	{/if}

	{#snippet footer()}
		Remembered it? <a href={resolve('/login')} class="font-medium text-primary hover:underline"
			>Back to sign in</a
		>
	{/snippet}
</AuthCard>
