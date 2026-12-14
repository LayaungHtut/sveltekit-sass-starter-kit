<script lang="ts">
	import { resolve } from '$app/paths';
	import { hasPermission, type Permission } from '$lib/authz/permissions';
	import ActivityItem from '$lib/components/app/ActivityItem.svelte';
	import {
		ArrowRight,
		Check,
		FolderKanban,
		KeyRound,
		MailCheck,
		Plus,
		ScrollText,
		UserPlus,
		Users
	} from '$lib/components/icons';
	import Seo from '$lib/components/Seo.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import EmptyState from '$lib/components/ui/EmptyState.svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import { pluralize } from '$lib/utils/format';
	import Panel from '$lib/components/ui/Panel.svelte';
	import RelativeTime from '$lib/components/ui/RelativeTime.svelte';

	let { data } = $props();
	const d = $derived(data.dashboard);
	const params = $derived({ org: data.organization.slug });
	const can = (permission: Permission) => hasPermission(data.role, permission);
	const firstName = $derived(data.user.name.split(' ')[0]);

	const checklist = $derived([
		{
			done: d.checklist.emailVerified,
			label: 'Verify your email address',
			href: resolve('/app/settings/account'),
			icon: MailCheck
		},
		{
			done: d.checklist.hasProject,
			label: 'Create your first project',
			href: resolve('/app/[org]/projects/new', params),
			icon: FolderKanban
		},
		...(data.features.organizations && can('member:invite')
			? [
					{
						done: d.checklist.hasTeammates,
						label: 'Invite a teammate',
						href: resolve('/app/[org]/members?invite=1', params),
						icon: UserPlus
					}
				]
			: [])
	]);
	const remaining = $derived(checklist.filter((item) => !item.done).length);

	const limitText = (used: number, limit: number | null) =>
		limit === null ? `${used}` : `${used} / ${limit}`;
</script>

<Seo title="Dashboard · {data.organization.name}" noindex />

<PageHeader
	title="Welcome back, {firstName}"
	description="Here’s what’s happening in {data.organization.name}."
>
	{#snippet actions()}
		{#if can('project:create')}
			<Button href={resolve('/app/[org]/projects/new', params)}
				><Plus aria-hidden="true" /> New project</Button
			>
		{/if}
	{/snippet}
</PageHeader>

{#if remaining > 0}
	<Panel
		title="Get started"
		description="{remaining} of {checklist.length} steps left."
		class="mb-6"
	>
		<ul class="grid gap-2 sm:grid-cols-3">
			{#each checklist as item (item.label)}
				<li>
					<a
						href={item.href}
						class={[
							'flex items-center gap-3 rounded-md border border-border px-3 py-2.5 text-sm transition-colors hover:bg-accent',
							item.done && 'text-muted-foreground'
						]}
					>
						<span
							class={[
								'flex size-6 shrink-0 items-center justify-center rounded-full',
								item.done
									? 'bg-success-soft text-success-soft-foreground'
									: 'bg-muted text-muted-foreground'
							]}
						>
							{#if item.done}<Check class="size-3.5" aria-hidden="true" />{:else}<item.icon
									class="size-3.5"
								/>{/if}
						</span>
						<span class={[item.done && 'line-through']}>{item.label}</span>
						<span class="sr-only">{item.done ? '(done)' : '(to do)'}</span>
					</a>
				</li>
			{/each}
		</ul>
	</Panel>
{/if}

<dl
	class="mb-6 grid grid-cols-2 divide-border overflow-hidden rounded-lg border border-border bg-surface lg:grid-cols-4 lg:divide-x"
>
	<div class="border-b border-border p-4 lg:border-b-0">
		<dt class="flex items-center gap-2 text-xs font-medium text-muted-foreground">
			<FolderKanban class="size-3.5" aria-hidden="true" /> Active projects
		</dt>
		<dd class="mt-1 text-2xl font-semibold tabular-nums">
			{limitText(d.counts.activeProjects, d.plan.limits.projects)}
		</dd>
		<dd class="text-xs text-muted-foreground">{d.counts.archivedProjects} archived</dd>
	</div>
	<div class="border-b border-l border-border p-4 lg:border-b-0 lg:border-l-0">
		<dt class="flex items-center gap-2 text-xs font-medium text-muted-foreground">
			<Users class="size-3.5" aria-hidden="true" /> Members
		</dt>
		<dd class="mt-1 text-2xl font-semibold tabular-nums">
			{limitText(d.counts.members + d.counts.pendingInvitations, d.plan.limits.members)}
		</dd>
		<dd class="text-xs text-muted-foreground">
			{pluralize(d.counts.pendingInvitations, 'pending invitation')}
		</dd>
	</div>
	<div class="p-4">
		<dt class="flex items-center gap-2 text-xs font-medium text-muted-foreground">
			<KeyRound class="size-3.5" aria-hidden="true" /> Active API keys
		</dt>
		<dd class="mt-1 text-2xl font-semibold tabular-nums">
			{d.counts.activeApiKeys === null
				? '—'
				: limitText(d.counts.activeApiKeys, d.plan.limits.apiKeys)}
		</dd>
		<dd class="text-xs text-muted-foreground">
			{d.counts.activeApiKeys === null ? 'Visible to admins' : 'Organization-wide'}
		</dd>
	</div>
	<div class="border-l border-border p-4 lg:border-l-0">
		<dt class="text-xs font-medium text-muted-foreground">Plan</dt>
		<dd class="mt-1 text-2xl font-semibold">{d.plan.name}</dd>
		{#if data.features.billing}
			<dd class="text-xs">
				<a
					href={resolve('/app/[org]/settings/billing', params)}
					class="text-primary hover:underline"
				>
					View billing
				</a>
			</dd>
		{/if}
	</div>
</dl>

<div class="grid grid-cols-1 gap-6 lg:grid-cols-5">
	<Panel title="Recently updated projects" class="lg:col-span-3">
		{#snippet headerActions()}
			<a
				href={resolve('/app/[org]/projects', params)}
				class="inline-flex items-center gap-1 text-sm text-primary hover:underline"
			>
				All projects <ArrowRight class="size-3.5" aria-hidden="true" />
			</a>
		{/snippet}
		{#if d.recentProjects.length === 0}
			<EmptyState
				icon={FolderKanban}
				title="No projects yet"
				description="Projects are the example module in this starter. Create one to see how tenant-scoped resources work."
			>
				{#if can('project:create')}
					<Button href={resolve('/app/[org]/projects/new', params)} size="sm">Create project</Button
					>
				{/if}
			</EmptyState>
		{:else}
			<ul class="-my-2 divide-y divide-border">
				{#each d.recentProjects as project (project.id)}
					<li>
						<a
							href={resolve('/app/[org]/projects/[id]', { ...params, id: project.id })}
							class="-mx-2 flex items-center justify-between gap-4 rounded-md px-2 py-2.5 hover:bg-accent/60"
						>
							<span class="min-w-0 truncate text-sm font-medium">{project.name}</span>
							<span class="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
								{#if project.status === 'archived'}<Badge>Archived</Badge>{/if}
								<RelativeTime date={project.updatedAt} />
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</Panel>

	<Panel title="Recent activity" class="lg:col-span-2">
		{#snippet headerActions()}
			{#if d.activity}
				<a
					href={resolve('/app/[org]/audit-log', params)}
					class="inline-flex items-center gap-1 text-sm text-primary hover:underline"
				>
					Audit log <ArrowRight class="size-3.5" aria-hidden="true" />
				</a>
			{/if}
		{/snippet}
		{#if !d.activity}
			<EmptyState
				icon={ScrollText}
				title="Activity is visible to admins"
				description="Owners and admins can see who changed what in the audit log."
			/>
		{:else if d.activity.length === 0}
			<p class="text-sm text-muted-foreground">No activity recorded yet.</p>
		{:else}
			<ul class="space-y-3">
				{#each d.activity as entry (entry.id)}
					<li><ActivityItem {entry} /></li>
				{/each}
			</ul>
		{/if}
	</Panel>
</div>
