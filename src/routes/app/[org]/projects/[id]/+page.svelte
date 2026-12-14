<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { hasPermission } from '$lib/authz/permissions';
	import ActivityItem from '$lib/components/app/ActivityItem.svelte';
	import { Archive, ArchiveRestore, ArrowLeft, Trash2 } from '$lib/components/icons';
	import ProjectFields from '$lib/components/projects/ProjectFields.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import Alert from '$lib/components/ui/Alert.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Dialog from '$lib/components/ui/Dialog.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import RelativeTime from '$lib/components/ui/RelativeTime.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';
	import { formatDateTime } from '$lib/utils/format';

	let { data, form } = $props();
	const project = $derived(data.project);
	const params = $derived({ org: data.organization.slug });
	const archived = $derived(project.status === 'archived');
	const canEdit = $derived(hasPermission(data.role, 'project:update') && !archived);
	const canArchive = $derived(hasPermission(data.role, 'project:archive'));
	const canDelete = $derived(hasPermission(data.role, 'project:delete'));

	let deleteOpen = $state(false);
	const save = new FormAction({ reset: false });
	const toggleArchive = new FormAction({ toastErrors: true });
	const remove = new FormAction({ toastErrors: true, onSuccess: () => (deleteOpen = false) });

	// Show the submitted values after a failed save, otherwise the stored ones.
	const values = $derived(form?.values && form?.errors ? form.values : project);
	const conflict = $derived(form?.message?.includes('changed by someone else') ?? false);
</script>

<Seo title="{project.name} · Projects" noindex />

<PageHeader title={project.name}>
	{#snippet eyebrow()}
		<a
			href={resolve('/app/[org]/projects', params)}
			class="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
		>
			<ArrowLeft class="size-3.5" aria-hidden="true" /> Projects
		</a>
	{/snippet}
	{#snippet actions()}
		{#if canArchive}
			<form
				method="POST"
				action={archived ? '?/restore' : '?/archive'}
				use:enhance={toggleArchive.enhance}
			>
				<Button type="submit" variant="outline" loading={toggleArchive.pending}>
					{#if archived}<ArchiveRestore aria-hidden="true" /> Restore{:else}<Archive
							aria-hidden="true"
						/> Archive{/if}
				</Button>
			</form>
		{/if}
		{#if canDelete}
			<Button variant="danger" onclick={() => (deleteOpen = true)}>
				<Trash2 aria-hidden="true" /> Delete
			</Button>
		{/if}
	{/snippet}
</PageHeader>

<div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
	<div class="space-y-6 lg:col-span-2">
		{#if archived}
			<Alert variant="info" title="This project is archived">
				Archived projects are read-only and don’t count toward your plan’s project limit.
				{#if canArchive}Restore it to make changes.{/if}
			</Alert>
		{/if}

		<Panel title="Details">
			{#if canEdit}
				<form
					method="POST"
					action="?/update"
					use:enhance={save.enhance}
					class="space-y-5"
					novalidate
				>
					{#if conflict}
						<Alert variant="warning" role="alert" title="Someone else saved changes">
							{form?.message}
							{#snippet actions()}
								<Button size="sm" variant="outline" onclick={() => invalidateAll()}
									>Load latest version</Button
								>
							{/snippet}
						</Alert>
					{:else}
						<FormMessage message={form?.errors ? null : form?.message} />
					{/if}
					<!-- Optimistic concurrency: the server rejects the save if the version changed. -->
					<input type="hidden" name="version" value={project.version} />
					<ProjectFields {values} errors={form?.errors} />
					<div class="flex justify-end">
						<Button type="submit" loading={save.pending}>Save changes</Button>
					</div>
				</form>
			{:else}
				<dl class="space-y-4 text-sm">
					<div>
						<dt class="font-medium">Name</dt>
						<dd class="mt-1 text-muted-foreground">{project.name}</dd>
					</div>
					<div>
						<dt class="font-medium">Description</dt>
						<dd class="mt-1 whitespace-pre-line text-muted-foreground">
							{project.description || 'No description.'}
						</dd>
					</div>
				</dl>
			{/if}
		</Panel>
	</div>

	<div class="space-y-6">
		<Panel title="About">
			<dl class="space-y-3 text-sm">
				<div class="flex justify-between gap-4">
					<dt class="text-muted-foreground">Status</dt>
					<dd>
						{#if archived}<Badge>Archived</Badge>{:else}<Badge variant="success">Active</Badge>{/if}
					</dd>
				</div>
				<div class="flex justify-between gap-4">
					<dt class="text-muted-foreground">Created</dt>
					<dd title={formatDateTime(project.createdAt)}>
						<RelativeTime date={project.createdAt} />
					</dd>
				</div>
				<div class="flex justify-between gap-4">
					<dt class="text-muted-foreground">Created by</dt>
					<dd class="truncate">{data.createdBy ?? 'Unknown'}</dd>
				</div>
				<div class="flex justify-between gap-4">
					<dt class="text-muted-foreground">Last updated</dt>
					<dd><RelativeTime date={project.updatedAt} /></dd>
				</div>
				<div class="flex justify-between gap-4">
					<dt class="text-muted-foreground">Revision</dt>
					<dd class="tabular-nums">{project.version}</dd>
				</div>
			</dl>
		</Panel>

		{#if data.history}
			<Panel title="History" description="From the organization audit log.">
				{#if data.history.length === 0}
					<p class="text-sm text-muted-foreground">No recorded changes.</p>
				{:else}
					<ul class="space-y-3">
						{#each data.history as entry (entry.id)}
							<li><ActivityItem {entry} /></li>
						{/each}
					</ul>
				{/if}
			</Panel>
		{/if}
	</div>
</div>

{#if canDelete}
	<Dialog
		bind:open={deleteOpen}
		title="Delete “{project.name}”?"
		description="This permanently deletes the project. It cannot be undone. Archiving keeps the project but hides it from the active list."
		dismissible={!remove.pending}
	>
		<form id="delete-project" method="POST" action="?/delete" use:enhance={remove.enhance}>
			<p class="text-sm text-muted-foreground">The deletion is recorded in the audit log.</p>
		</form>
		{#snippet footer()}
			<Button variant="outline" onclick={() => (deleteOpen = false)} disabled={remove.pending}
				>Cancel</Button
			>
			<Button type="submit" form="delete-project" variant="destructive" loading={remove.pending}>
				Delete project
			</Button>
		{/snippet}
	</Dialog>
{/if}
