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

<Seo title="Choose a new password" noindex />

{#if data.valid}
	<AuthCard
		title="Choose a new password"
		description="For {data.email}. You’ll be signed in afterwards."
	>
		<form method="POST" use:enhance={submit.enhance} class="space-y-4" novalidate>
			<FormMessage message={form?.message} />
			<!-- Helps password managers associate the new password with the account. -->
			<input type="hidden" name="username" autocomplete="username" value={data.email} />
			<TextField
				label="New password"
				name="password"
				type="password"
				autocomplete="new-password"
				required
				minlength={data.passwordMinLength}
				hint="At least {data.passwordMinLength} characters."
				errors={form?.errors?.password}
			/>
			<TextField
				label="Confirm new password"
				name="confirmPassword"
				type="password"
				autocomplete="new-password"
				required
				errors={form?.errors?.confirmPassword}
			/>
			<Button type="submit" class="w-full" loading={submit.pending}>Reset password</Button>
		</form>
	</AuthCard>
{:else}
	<AuthCard title="This link can’t be used">
		<Alert variant="warning">
			The password reset link is invalid, has expired, or was already used. Reset links are valid
			for 1 hour and work once.
		</Alert>
		<Button href={resolve('/forgot-password')} class="mt-6 w-full">Request a new link</Button>
	</AuthCard>
{/if}
