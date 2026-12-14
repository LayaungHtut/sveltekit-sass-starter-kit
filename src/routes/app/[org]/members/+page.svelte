<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { canChangeRole, canRemoveMember, hasPermission } from '$lib/authz/permissions';
	import { ROLE_DESCRIPTIONS, ROLE_LABELS, type Role } from '$lib/authz/roles';
	import { ChevronDown, Mail, RefreshCw, Search, Trash2, UserPlus } from '$lib/components/icons';
	import Seo from '$lib/components/Seo.svelte';
	import Avatar from '$lib/components/ui/Avatar.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Dialog from '$lib/components/ui/Dialog.svelte';
	import FormField from '$lib/components/ui/FormField.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import Menu from '$lib/components/ui/Menu.svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import RelativeTime from '$lib/components/ui/RelativeTime.svelte';
	import TextField from '$lib/components/ui/TextField.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();

	const canInvite = $derived(hasPermission(data.role, 'member:invite'));
	const ownerCount = $derived(data.members.filter((m) => m.role === 'owner').length);
	const atLimit = $derived(data.seats.limit !== null && data.seats.used >= data.seats.limit);

	let filter = $state(page.url.searchParams.get('q') ?? '');
	const visibleMembers = $derived.by(() => {
		const q = filter.trim().toLowerCase();
		return q
			? data.members.filter(
					(m) => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
				)
			: data.members;
	});

	let inviteOpen = $state(page.url.searchParams.has('invite'));
	let removing = $state<{ id: string; name: string; self: boolean } | null>(null);
	let removeOpen = $state(false);

	const invite = new FormAction({ onSuccess: () => (inviteOpen = false) });
	const roleChange = new FormAction({ toastErrors: true });
	const invitationAction = new FormAction({ toastErrors: true });
	const remove = new FormAction({ toastErrors: true, onSuccess: () => (removeOpen = false) });

	function rolesFor(member: { role: Role; userId: string }): Role[] {
		return data.assignableRoles.filter(
			(role) =>
				canChangeRole({
					actorRole: data.role,
					targetRole: member.role,
					newRole: role,
					isSelf: member.userId === data.currentUserId,
					ownerCount
				}).allowed
		);
	}

	function canRemove(member: { role: Role; userId: string }) {
		return canRemoveMember({
			actorRole: data.role,
			targetRole: member.role,
			isSelf: member.userId === data.currentUserId,
			ownerCount
		}).allowed;
	}

	function confirmRemove(member: { membershipId: string; name: string; userId: string }) {
		removing = {
			id: member.membershipId,
			name: member.name,
			self: member.userId === data.currentUserId
		};
		removeOpen = true;
	}

	const inviteErrors = $derived(form && 'errors' in form ? form.errors : undefined);
</script>

<Seo title="Members · {data.organization.name}" noindex />

<PageHeader
	title="Members"
	description="People with access to {data.organization.name} and what they can do."
>
	{#snippet actions()}
		{#if canInvite}
			<Button onclick={() => (inviteOpen = true)} disabled={atLimit}>
				<UserPlus aria-hidden="true" /> Invite member
			</Button>
		{/if}
	{/snippet}
</PageHeader>

{#if data.seats.limit !== null}
	<p class="-mt-3 mb-5 text-sm text-muted-foreground">
		{data.seats.used} of {data.seats.limit} seats used (members and pending invitations).
		{#if atLimit}Upgrade your plan or revoke an invitation to invite more people.{/if}
	</p>
{/if}

<Panel>
	<div class="mb-4 max-w-xs">
		<label class="relative block">
			<span class="sr-only">Filter members</span>
			<Search
				class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
				aria-hidden="true"
			/>
			<input
				type="search"
				bind:value={filter}
				placeholder="Filter by name or email"
				class="input pl-8"
			/>
		</label>
	</div>

	<ul class="-mx-5 divide-y divide-border border-t border-border">
		{#each visibleMembers as member (member.membershipId)}
			{@const roles = rolesFor(member)}
			{@const self = member.userId === data.currentUserId}
			<li class="flex flex-wrap items-center gap-3 px-5 py-3">
				<Avatar name={member.name} src={member.avatarUrl} size="md" />
				<div class="min-w-[12rem] flex-1">
					<p class="truncate text-sm font-medium">
						{member.name}
						{#if self}<span class="font-normal text-muted-foreground">(you)</span>{/if}
					</p>
					<p class="truncate text-xs text-muted-foreground">
						{member.email} · joined <RelativeTime date={member.joinedAt} />
					</p>
				</div>

				{#if roles.length > 0}
					<Menu label="Change role for {member.name}" align="end" class="w-72">
						{#snippet trigger(attrs)}
							<button
								type="button"
								{...attrs}
								class="inline-flex items-center gap-1 rounded-md border border-input px-2.5 py-1 text-sm hover:bg-accent"
							>
								{ROLE_LABELS[member.role]}
								<ChevronDown class="size-3.5 text-muted-foreground" aria-hidden="true" />
								<span class="sr-only">— change role</span>
							</button>
						{/snippet}
						<form method="POST" action="?/changeRole" use:enhance={roleChange.enhance}>
							<input type="hidden" name="membershipId" value={member.membershipId} />
							{#each roles as role (role)}
								<button
									type="submit"
									role="menuitem"
									name="role"
									value={role}
									class="flex-col !items-start"
								>
									<span class="font-medium">{ROLE_LABELS[role]}</span>
									<span class="text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</span>
								</button>
							{/each}
						</form>
					</Menu>
				{:else}
					<Badge variant={member.role === 'owner' ? 'primary' : 'neutral'}
						>{ROLE_LABELS[member.role]}</Badge
					>
				{/if}

				{#if canRemove(member)}
					<Button variant="subtle" size="sm" onclick={() => confirmRemove(member)}>
						{self ? 'Leave' : 'Remove'}
					</Button>
				{/if}
			</li>
		{:else}
			<li class="px-5 py-8 text-center text-sm text-muted-foreground">
				No members match “{filter}”.
			</li>
		{/each}
	</ul>
</Panel>

{#if canInvite}
	<Panel
		title="Pending invitations"
		description="Invitations expire after 7 days. Resending creates a new link and invalidates the old one."
		class="mt-6"
	>
		{#if data.invitations.length === 0}
			<p class="text-sm text-muted-foreground">No pending invitations.</p>
		{:else}
			<ul class="-mx-5 -my-5 divide-y divide-border">
				{#each data.invitations as invitation (invitation.id)}
					{@const expired = new Date(invitation.expiresAt) <= new Date()}
					<li class="flex flex-wrap items-center gap-3 px-5 py-3">
						<span
							class="flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground"
						>
							<Mail class="size-4" aria-hidden="true" />
						</span>
						<div class="min-w-[12rem] flex-1">
							<p class="truncate text-sm font-medium">{invitation.email}</p>
							<p class="text-xs text-muted-foreground">
								{ROLE_LABELS[invitation.role]} · invited by {invitation.invitedBy ??
									'a former member'} ·
								{#if expired}<span class="text-destructive">expired</span>{:else}expires <RelativeTime
										date={invitation.expiresAt}
									/>{/if}
							</p>
						</div>
						<form method="POST" use:enhance={invitationAction.enhance} class="flex gap-1">
							<input type="hidden" name="id" value={invitation.id} />
							<Button type="submit" variant="ghost" size="sm" formaction="?/resendInvitation">
								<RefreshCw aria-hidden="true" /> Resend
							</Button>
							<Button
								type="submit"
								variant="danger-ghost"
								size="sm"
								formaction="?/revokeInvitation"
							>
								<Trash2 aria-hidden="true" /> Revoke
							</Button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
	</Panel>

	<Dialog
		bind:open={inviteOpen}
		title="Invite a member"
		description="They’ll get an email with a link to join {data.organization.name}."
	>
		<form
			id="invite-form"
			method="POST"
			action="?/invite"
			use:enhance={invite.enhance}
			class="space-y-4"
			novalidate
		>
			<FormMessage message={inviteErrors ? null : form?.message} />
			<TextField
				label="Email address"
				name="email"
				type="email"
				autocomplete="off"
				required
				errors={inviteErrors?.email}
			/>
			<FormField label="Role" id="invite-role" errors={inviteErrors?.role}>
				{#snippet children(attrs)}
					<select name="role" class="input" {...attrs}>
						{#each data.assignableRoles.filter((role) => role !== 'owner') as role (role)}
							<option value={role} selected={role === 'member'}>
								{ROLE_LABELS[role]} — {ROLE_DESCRIPTIONS[role]}
							</option>
						{/each}
					</select>
				{/snippet}
			</FormField>
		</form>
		{#snippet footer()}
			<Button variant="outline" onclick={() => (inviteOpen = false)}>Cancel</Button>
			<Button type="submit" form="invite-form" loading={invite.pending}>Send invitation</Button>
		{/snippet}
	</Dialog>
{/if}

<Dialog
	bind:open={removeOpen}
	title={removing?.self
		? `Leave ${data.organization.name}?`
		: `Remove ${removing?.name ?? 'member'}?`}
	description={removing?.self
		? 'You will lose access to its projects and settings. An admin can invite you again.'
		: 'They will immediately lose access to this organization. API keys they created keep working until revoked.'}
	dismissible={!remove.pending}
>
	<form id="remove-member" method="POST" action="?/remove" use:enhance={remove.enhance}>
		<input type="hidden" name="id" value={removing?.id ?? ''} />
		<p class="text-sm text-muted-foreground">This is recorded in the audit log.</p>
	</form>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (removeOpen = false)} disabled={remove.pending}
			>Cancel</Button
		>
		<Button type="submit" form="remove-member" variant="destructive" loading={remove.pending}>
			{removing?.self ? 'Leave organization' : 'Remove member'}
		</Button>
	{/snippet}
</Dialog>
