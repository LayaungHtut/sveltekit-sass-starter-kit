<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { hasPermission } from '$lib/authz/permissions';
	import { Download, Trash2 } from '$lib/components/icons';
	import Seo from '$lib/components/Seo.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Dialog from '$lib/components/ui/Dialog.svelte';
	import FormField from '$lib/components/ui/FormField.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import TextField from '$lib/components/ui/TextField.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();
	const canUpdate = $derived(hasPermission(data.role, 'organization:update'));
	const canDelete = $derived(hasPermission(data.role, 'organization:delete'));
	const canExport = $derived(hasPermission(data.role, 'organization:export'));

	const save = new FormAction({ reset: false });
	const remove = new FormAction({ reset: false });
	let deleteOpen = $state(false);
	let confirmation = $state('');

	const errors = $derived(form?.errors);
	const urlPrefix = $derived(`${data.appUrl.replace(/^https?:\/\//, '')}/app/`);
</script>

<Seo title="Settings · {data.organization.name}" noindex />

<div class="max-w-3xl space-y-6">
	<form method="POST" action="?/update" use:enhance={save.enhance} novalidate>
		<Panel title="General" description="The organization’s name and URL.">
			<div class="space-y-5">
				<FormMessage message={errors ? null : form?.message} />
				<TextField
					label="Name"
					name="name"
					required
					maxlength={64}
					value={form?.values?.name ?? data.organization.name}
					errors={errors?.name}
					disabled={!canUpdate}
				/>
				<FormField
					label="URL"
					id="slug"
					hint="Changing the URL breaks existing links and bookmarks to this organization."
					errors={errors?.slug}
				>
					{#snippet children(attrs)}
						<div class="flex rounded-md shadow-xs">
							<span
								class="inline-flex items-center rounded-l-md border border-r-0 border-input bg-muted px-3 text-sm text-muted-foreground"
								>{urlPrefix}</span
							>
							<input
								class="input rounded-l-none shadow-none"
								name="slug"
								required
								maxlength="48"
								value={form?.values?.slug ?? data.organization.slug}
								disabled={!canUpdate}
								{...attrs}
							/>
						</div>
					{/snippet}
				</FormField>
			</div>
			{#snippet footer()}
				{#if canUpdate}
					<Button type="submit" loading={save.pending}>Save</Button>
				{:else}
					<p class="text-sm text-muted-foreground">
						Only owners and admins can change these settings.
					</p>
				{/if}
			{/snippet}
		</Panel>
	</form>

	{#if canExport}
		<Panel
			title="Export data"
			description="Download members, invitations, projects, API key metadata, subscription and audit log as JSON. The export is recorded in the audit log."
		>
			<Button
				variant="outline"
				href={resolve('/app/[org]/export', { org: data.organization.slug })}
				download
			>
				<Download aria-hidden="true" /> Download export
			</Button>
		</Panel>
	{/if}

	{#if canDelete}
		<Panel title="Delete organization" tone="danger">
			<p class="text-sm text-muted-foreground">
				Permanently deletes {data.organization.name} with all of its projects, members, invitations, API
				keys, billing records and audit log. Members are notified. This cannot be undone.
			</p>
			{#snippet footer()}
				<Button variant="destructive" onclick={() => (deleteOpen = true)}>
					<Trash2 aria-hidden="true" /> Delete organization
				</Button>
			{/snippet}
		</Panel>

		<Dialog
			bind:open={deleteOpen}
			title="Delete {data.organization.name}?"
			dismissible={!remove.pending}
		>
			<form
				id="delete-org"
				method="POST"
				action="?/delete"
				use:enhance={remove.enhance}
				class="space-y-4"
				novalidate
			>
				<p class="text-sm text-muted-foreground">
					Everything in this organization will be permanently deleted. Consider exporting its data
					first.
				</p>
				<TextField
					label="Type {data.organization.slug} to confirm"
					name="confirmation"
					autocomplete="off"
					bind:value={confirmation}
					errors={errors?.confirmation}
				/>
			</form>
			{#snippet footer()}
				<Button variant="outline" onclick={() => (deleteOpen = false)} disabled={remove.pending}
					>Cancel</Button
				>
				<Button
					type="submit"
					form="delete-org"
					variant="destructive"
					loading={remove.pending}
					disabled={confirmation !== data.organization.slug}
				>
					Delete permanently
				</Button>
			{/snippet}
		</Dialog>
	{/if}
</div>
