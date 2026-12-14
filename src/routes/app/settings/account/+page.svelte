<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Download, Trash2 } from '$lib/components/icons';
	import Seo from '$lib/components/Seo.svelte';
	import Alert from '$lib/components/ui/Alert.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Dialog from '$lib/components/ui/Dialog.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import TextField from '$lib/components/ui/TextField.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();
	const resend = new FormAction({ toastErrors: true });
	const changeEmail = new FormAction();
	const remove = new FormAction({ reset: false });
	let deleteOpen = $state(false);

	const errors = $derived(form?.errors);
	const blocked = $derived(data.deletion.blocking.length > 0);
</script>

<Seo title="Account" noindex />

<Panel title="Email address">
	<div class="flex flex-wrap items-center gap-3">
		<p class="text-sm font-medium">{data.user.email}</p>
		{#if data.user.emailVerified}
			<Badge variant="success">Verified</Badge>
		{:else}
			<Badge variant="warning">Not verified</Badge>
			<form method="POST" action="?/resendVerification" use:enhance={resend.enhance}>
				<Button type="submit" size="sm" variant="outline" loading={resend.pending}
					>Resend verification email</Button
				>
			</form>
			{#if data.devMailbox}
				<a href={resolve('/dev/mailbox')} class="text-sm text-primary hover:underline"
					>Open dev mailbox</a
				>
			{/if}
		{/if}
	</div>
</Panel>

<form method="POST" action="?/changeEmail" use:enhance={changeEmail.enhance} novalidate>
	<Panel
		title="Change email"
		description="We’ll send a confirmation link to the new address. Your sign-in email changes only after you open it."
	>
		<div class="grid gap-4 sm:grid-cols-2">
			<TextField
				label="New email"
				name="newEmail"
				type="email"
				autocomplete="email"
				required
				value={form?.values?.newEmail ?? ''}
				errors={errors?.newEmail}
			/>
			<TextField
				label="Current password"
				name="password"
				type="password"
				autocomplete="current-password"
				required
				errors={errors?.password}
			/>
		</div>
		{#snippet footer()}
			<Button type="submit" loading={changeEmail.pending}>Send confirmation link</Button>
		{/snippet}
	</Panel>
</form>

<Panel
	title="Export your data"
	description="Download your profile, memberships, sessions, notifications, preferences and security log as JSON."
>
	<Button variant="outline" href={resolve('/app/settings/export')} download>
		<Download aria-hidden="true" /> Download my data
	</Button>
</Panel>

<Panel title="Delete account" tone="danger">
	<div class="space-y-3 text-sm">
		<p class="text-muted-foreground">
			Permanently deletes your account, sessions, notifications and personal security log. This
			cannot be undone.
		</p>
		{#if blocked}
			<Alert variant="warning" title="Action needed first">
				You are the only owner of
				{#each data.deletion.blocking as org, index (org.id)}
					<a href={resolve('/app/[org]/members', { org: org.slug })} class="font-medium underline"
						>{org.name}</a
					>{index < data.deletion.blocking.length - 1 ? ', ' : ''}
				{/each}. Make another member an owner, or delete the organization, before deleting your
				account.
			</Alert>
		{/if}
		{#if data.deletion.deleted.length > 0}
			<p>
				<strong>Also deleted</strong> (you are the only member):
				{data.deletion.deleted.map((org) => org.name).join(', ')}.
			</p>
		{/if}
		{#if data.deletion.left.length > 0}
			<p>
				<strong>You will leave:</strong>
				{data.deletion.left.map((org) => org.name).join(', ')}. Their data stays; your past actions
				remain in their audit logs as “Deleted user”.
			</p>
		{/if}
	</div>
	{#snippet footer()}
		<Button variant="destructive" disabled={blocked} onclick={() => (deleteOpen = true)}>
			<Trash2 aria-hidden="true" /> Delete account
		</Button>
	{/snippet}
</Panel>

<Dialog bind:open={deleteOpen} title="Delete your account?" dismissible={!remove.pending}>
	<form
		id="delete-account"
		method="POST"
		action="?/deleteAccount"
		use:enhance={remove.enhance}
		class="space-y-4"
		novalidate
	>
		<FormMessage message={errors ? null : form?.message} />
		<TextField
			label="Password"
			name="password"
			type="password"
			autocomplete="current-password"
			required
			errors={errors?.password}
		/>
		<TextField
			label="Type DELETE to confirm"
			name="confirmation"
			autocomplete="off"
			required
			errors={errors?.confirmation}
		/>
		<label class="flex items-start gap-2 text-sm">
			<input
				type="checkbox"
				name="acknowledge"
				class="mt-0.5 rounded border-input text-destructive"
			/>
			<span
				>I understand that my account and the data listed above will be permanently deleted.</span
			>
		</label>
		{#if errors?.acknowledge}<p class="text-xs font-medium text-destructive">
				{errors.acknowledge[0]}
			</p>{/if}
	</form>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (deleteOpen = false)} disabled={remove.pending}
			>Cancel</Button
		>
		<Button type="submit" form="delete-account" variant="destructive" loading={remove.pending}>
			Delete my account
		</Button>
	{/snippet}
</Dialog>
