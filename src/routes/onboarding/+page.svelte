<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import InvitationList from '$lib/components/app/InvitationList.svelte';
	import OrganizationFields from '$lib/components/app/OrganizationFields.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();
	const create = new FormAction({ reset: false });
	const firstName = $derived(data.user.name.split(' ')[0]);
	const urlPrefix = $derived(`${data.appUrl.replace(/^https?:\/\//, '')}/app/`);
	const hasOrganization = $derived(data.organizations.length > 0);
</script>

<Seo title="Set up your workspace" noindex />

<h1 class="text-xl font-semibold tracking-tight">Welcome, {firstName}!</h1>

{#if hasOrganization}
	<p class="mt-2 text-sm text-muted-foreground">
		You’re already a member of {data.organizations.map((org) => org.name).join(', ')}.
	</p>
	<Button href={resolve('/onboarding/profile')} class="mt-6 w-full">Continue</Button>
{:else}
	{#if data.invitations.length > 0}
		<p class="mt-2 text-sm text-muted-foreground">You’ve been invited to join:</p>
		<div class="mt-4">
			<InvitationList invitations={data.invitations} declineAction="/app/invitations?/decline" />
		</div>
		<p class="mt-6 text-sm text-muted-foreground">Or create your own organization:</p>
	{:else}
		<p class="mt-2 text-sm text-muted-foreground">
			{data.features.organizations
				? 'Create an organization for your team. You can invite people and create more organizations later.'
				: 'Name your workspace. You can change it later in settings.'}
		</p>
	{/if}

	<form
		method="POST"
		action="?/create"
		use:enhance={create.enhance}
		class="mt-6 space-y-5"
		novalidate
	>
		<FormMessage message={form?.errors ? null : form?.message} />
		<OrganizationFields
			values={form?.values}
			errors={form?.errors}
			defaultName="{firstName}’s workspace"
			{urlPrefix}
		/>
		<Button type="submit" class="w-full" loading={create.pending}>Create and continue</Button>
	</form>
{/if}
