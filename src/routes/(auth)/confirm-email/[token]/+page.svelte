<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import AuthCard from '$lib/components/auth/AuthCard.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import Alert from '$lib/components/ui/Alert.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { form } = $props();
	const submit = new FormAction();
</script>

<Seo title="Confirm your new email" noindex />

<AuthCard
	title="Confirm your new email"
	description="After confirming, you’ll sign in with this address. We’ll notify your previous address."
>
	{#if form?.message}
		<Alert variant="warning" role="alert">{form.message}</Alert>
		<Button href={resolve('/app/settings/account')} variant="outline" class="mt-6 w-full">
			Go to account settings
		</Button>
	{:else}
		<form method="POST" use:enhance={submit.enhance}>
			<Button type="submit" class="w-full" loading={submit.pending}>Confirm new email</Button>
		</form>
	{/if}
</AuthCard>
