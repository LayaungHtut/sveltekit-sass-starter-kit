<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Logo from '$lib/components/brand/Logo.svelte';
	import AuthCard from '$lib/components/auth/AuthCard.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import Alert from '$lib/components/ui/Alert.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import { brand } from '$lib/config/brand';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();
	const accept = new FormAction();
	const here = $derived(page.url.pathname);
</script>

<Seo title="Invitation" noindex />

<div class="flex min-h-dvh flex-col items-center bg-subtle px-4 py-10">
	<a href={resolve('/')} aria-label="{brand.name} home" class="mb-10"><Logo /></a>
	<main id="main" class="w-full max-w-sm">
		{#if !data.invitation}
			<AuthCard title="Invitation not found">
				<Alert variant="warning">
					This invitation link is invalid or has already been used. Ask the person who invited you
					to send a new one.
				</Alert>
			</AuthCard>
		{:else if data.invitation.expired}
			<AuthCard title="Invitation expired">
				<Alert variant="warning">
					This invitation to {data.invitation.organizationName} has expired. Ask
					{data.invitation.inviterName ?? 'an admin'} to send a new one.
				</Alert>
			</AuthCard>
		{:else}
			<AuthCard
				title="Join {data.invitation.organizationName}"
				description="{data.invitation.inviterName ?? 'An admin'} invited {data.invitation
					.email} to join as {data.invitation.role}."
			>
				{#if !data.signedInAs}
					<p class="text-sm text-muted-foreground">
						Sign in or create an account with <strong class="text-foreground"
							>{data.invitation.email}</strong
						> to accept.
					</p>
					<div class="mt-6 grid gap-2">
						<Button
							href={resolve(
								`/register?email=${encodeURIComponent(data.invitation.email)}&redirectTo=${encodeURIComponent(here)}`
							)}>Create account</Button
						>
						<Button
							variant="outline"
							href={resolve(`/login?redirectTo=${encodeURIComponent(here)}`)}>Sign in</Button
						>
					</div>
				{:else if data.signedInAs !== data.invitation.email}
					<Alert variant="warning">
						You’re signed in as <strong>{data.signedInAs}</strong>, but this invitation is for
						<strong>{data.invitation.email}</strong>. Sign out and sign in with the invited address.
					</Alert>
					<form method="POST" action="/logout" class="mt-6">
						<Button type="submit" variant="outline" class="w-full">Sign out</Button>
					</form>
				{:else}
					<form method="POST" action="?/accept" use:enhance={accept.enhance} class="space-y-4">
						<FormMessage message={form?.message} />
						<Button type="submit" class="w-full" loading={accept.pending}>Accept invitation</Button>
					</form>
				{/if}
			</AuthCard>
		{/if}
	</main>
</div>
