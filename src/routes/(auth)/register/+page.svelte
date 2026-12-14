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
	const submit = new FormAction({ reset: false });

	const loginHref = $derived(
		data.redirectTo
			? resolve(`/login?redirectTo=${encodeURIComponent(data.redirectTo)}`)
			: resolve('/login')
	);
</script>

<Seo title="Create an account" description="Create your account to get started." />

<AuthCard
	title="Create your account"
	description="Start with a free workspace. No credit card needed."
>
	<form method="POST" use:enhance={submit.enhance} class="space-y-4" novalidate>
		<FormMessage message={form?.message && !form?.errors ? form.message : null} />
		{#if data.redirectTo}<input type="hidden" name="redirectTo" value={data.redirectTo} />{/if}
		<TextField
			label="Full name"
			name="name"
			autocomplete="name"
			required
			value={form?.values?.name ?? ''}
			errors={form?.errors?.name}
		/>
		<TextField
			label="Email"
			name="email"
			type="email"
			autocomplete="email"
			required
			value={form?.values?.email ?? data.email}
			errors={form?.errors?.email}
		/>
		<TextField
			label="Password"
			name="password"
			type="password"
			autocomplete="new-password"
			required
			minlength={data.passwordMinLength}
			hint="At least {data.passwordMinLength} characters. A short phrase is easy to remember."
			errors={form?.errors?.password}
		/>
		<Button type="submit" class="w-full" loading={submit.pending}>Create account</Button>
	</form>

	{#snippet footer()}
		Already have an account? <a href={loginHref} class="font-medium text-primary hover:underline"
			>Sign in</a
		>
	{/snippet}
</AuthCard>
