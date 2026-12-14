<script lang="ts">
	import { Mail } from '$lib/components/icons';
	import InvitationList from '$lib/components/app/InvitationList.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import Alert from '$lib/components/ui/Alert.svelte';
	import EmptyState from '$lib/components/ui/EmptyState.svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';

	let { data } = $props();
</script>

<Seo title="Invitations" noindex />

<div class="max-w-3xl">
	<PageHeader title="Invitations" description="Organizations that invited {data.user.email}." />
	{#if !data.user.emailVerified}
		<Alert variant="warning">Verify your email address to see invitations sent to it.</Alert>
	{:else if data.invitations.length === 0}
		<EmptyState
			icon={Mail}
			title="No pending invitations"
			description="When someone invites you, it will show up here."
		/>
	{:else}
		<InvitationList invitations={data.invitations} />
	{/if}
</div>
