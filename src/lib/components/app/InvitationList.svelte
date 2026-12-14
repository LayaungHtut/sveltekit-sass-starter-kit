<script lang="ts">
	import { enhance } from '$app/forms';
	import Avatar from '$lib/components/ui/Avatar.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import RelativeTime from '$lib/components/ui/RelativeTime.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	interface Props {
		invitations: {
			id: string;
			role: string;
			expiresAt: Date | string;
			organizationName: string;
			inviterName: string | null;
		}[];
		/** Form action paths, relative to the page that renders the list. */
		acceptAction?: string;
		declineAction?: string;
	}
	let { invitations, acceptAction = '?/accept', declineAction = '?/decline' }: Props = $props();
	const respond = new FormAction({ toastErrors: true });
</script>

<ul class="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
	{#each invitations as invitation (invitation.id)}
		<li class="flex flex-wrap items-center gap-3 px-4 py-3">
			<Avatar name={invitation.organizationName} size="md" class="rounded-md" />
			<div class="min-w-0 flex-1">
				<p class="truncate text-sm font-medium">{invitation.organizationName}</p>
				<p class="text-xs text-muted-foreground">
					{invitation.inviterName ?? 'An admin'} invited you as {invitation.role} · expires
					<RelativeTime date={invitation.expiresAt} />
				</p>
			</div>
			<form method="POST" use:enhance={respond.enhance} class="flex gap-2">
				<input type="hidden" name="id" value={invitation.id} />
				<Button type="submit" variant="ghost" size="sm" formaction={declineAction}>Decline</Button>
				<Button type="submit" size="sm" formaction={acceptAction}>Accept</Button>
			</form>
		</li>
	{/each}
</ul>
