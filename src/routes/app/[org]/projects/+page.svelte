<script lang="ts">
	import { goto } from '$app/navigation';
	import { navigating } from '$app/state';
	import { resolve } from '$app/paths';
	import { hasPermission } from '$lib/authz/permissions';
	import { FolderKanban, Plus, Search } from '$lib/components/icons';
	import Seo from '$lib/components/Seo.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import EmptyState from '$lib/components/ui/EmptyState.svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Pagination from '$lib/components/ui/Pagination.svelte';
	import RelativeTime from '$lib/components/ui/RelativeTime.svelte';
	import { buildQuery } from '$lib/utils/query';
	import type { ProjectSort, ProjectStatusFilter } from '$lib/validation/projects';

	let { data } = $props();
	const params = $derived({ org: data.organization.slug });
	const canCreate = $derived(hasPermission(data.role, 'project:create'));

	let search = $derived(data.query.q ?? '');

	/** Builds the list URL from the current filters with some values overridden. */
	function listHref(overrides: {
		q?: string;
		status?: ProjectStatusFilter;
		sort?: ProjectSort;
		page?: number;
	}) {
		const qs = buildQuery(
			{
				q: data.query.q ?? '',
				status: data.query.status,
				sort: data.query.sort,
				page: 1,
				...overrides
			},
			{ status: 'active', sort: 'updated', page: 1 }
		);
		return resolve(qs ? `/app/[org]/projects?${qs}` : '/app/[org]/projects', params);
	}

	// Search as you type (the form still works without JavaScript by pressing Enter).
	let timer: ReturnType<typeof setTimeout> | undefined;
	function onSearchInput() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			goto(listHref({ q: search.trim() }), { keepFocus: true, noScroll: true, replaceState: true });
		}, 250);
	}

	const tabs: {
		value: ProjectStatusFilter;
		label: string;
		count: (c: { active: number; archived: number }) => number;
	}[] = [
		{ value: 'active', label: 'Active', count: (c) => c.active },
		{ value: 'archived', label: 'Archived', count: (c) => c.archived },
		{ value: 'all', label: 'All', count: (c) => c.active + c.archived }
	];

	const loading = $derived(navigating.to?.route.id === '/app/[org]/projects');
	const filtered = $derived(Boolean(data.query.q) || data.query.status !== 'active');
</script>

<Seo title="Projects · {data.organization.name}" noindex />

<PageHeader
	title="Projects"
	description="The example tenant-scoped module. Copy its structure for your own features."
>
	{#snippet actions()}
		{#if canCreate}
			<Button href={resolve('/app/[org]/projects/new', params)}
				><Plus aria-hidden="true" /> New project</Button
			>
		{/if}
	{/snippet}
</PageHeader>

<div class="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
	<nav aria-label="Filter by status" class="flex gap-1 rounded-md bg-muted p-1 text-sm">
		{#each tabs as tab (tab.value)}
			{@const active = data.query.status === tab.value}
			<a
				href={listHref({ status: tab.value })}
				aria-current={active ? 'page' : undefined}
				class={[
					'flex items-center gap-1.5 rounded px-3 py-1 font-medium transition-colors',
					active
						? 'bg-surface text-foreground shadow-xs'
						: 'text-muted-foreground hover:text-foreground'
				]}
			>
				{tab.label}
				<span class="text-xs text-muted-foreground tabular-nums">{tab.count(data.counts)}</span>
			</a>
		{/each}
	</nav>

	<form method="GET" class="flex flex-1 gap-2 md:max-w-md" role="search" data-sveltekit-keepfocus>
		{#if data.query.status !== 'active'}<input
				type="hidden"
				name="status"
				value={data.query.status}
			/>{/if}
		<label class="relative flex-1">
			<span class="sr-only">Search projects</span>
			<Search
				class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
				aria-hidden="true"
			/>
			<input
				type="search"
				name="q"
				bind:value={search}
				oninput={onSearchInput}
				placeholder="Search by name or description"
				class="input pl-8"
				maxlength="100"
			/>
		</label>
		<label>
			<span class="sr-only">Sort by</span>
			<select
				name="sort"
				class="input w-auto pr-8"
				value={data.query.sort}
				onchange={(event) =>
					goto(listHref({ sort: event.currentTarget.value as ProjectSort }), {
						noScroll: true,
						keepFocus: true
					})}
			>
				<option value="updated">Last updated</option>
				<option value="created">Newest</option>
				<option value="name">Name</option>
			</select>
		</label>
	</form>
</div>

<div class={['transition-opacity', loading && 'opacity-60']} aria-busy={loading}>
	{#if data.projects.items.length === 0}
		{#if filtered}
			<EmptyState
				icon={Search}
				title="No matching projects"
				description={data.query.q
					? `Nothing matches “${data.query.q}” in ${data.query.status === 'all' ? 'any' : data.query.status} projects.`
					: `There are no ${data.query.status} projects.`}
			>
				<Button variant="outline" size="sm" href={resolve('/app/[org]/projects', params)}
					>Clear filters</Button
				>
			</EmptyState>
		{:else}
			<EmptyState
				icon={FolderKanban}
				title="Create your first project"
				description="Projects belong to {data.organization
					.name} and are visible to all of its members."
			>
				{#if canCreate}
					<Button href={resolve('/app/[org]/projects/new', params)}
						><Plus aria-hidden="true" /> New project</Button
					>
				{/if}
			</EmptyState>
		{/if}
	{:else}
		<div class="overflow-hidden rounded-lg border border-border bg-surface">
			<table class="w-full text-sm">
				<caption class="sr-only">Projects</caption>
				<thead class="border-b border-border bg-subtle text-left text-xs text-muted-foreground">
					<tr>
						<th scope="col" class="w-full px-4 py-2.5 font-medium">Name</th>
						<th scope="col" class="hidden w-28 px-4 py-2.5 font-medium sm:table-cell">Status</th>
						<th
							scope="col"
							class="hidden w-36 px-4 py-2.5 font-medium whitespace-nowrap md:table-cell"
						>
							Created
						</th>
						<th scope="col" class="w-36 px-4 py-2.5 text-right font-medium whitespace-nowrap"
							>Updated</th
						>
					</tr>
				</thead>
				<tbody class="divide-y divide-border">
					{#each data.projects.items as project (project.id)}
						<tr class="group relative hover:bg-accent/50">
							<td class="max-w-0 px-4 py-3">
								<a
									href={resolve('/app/[org]/projects/[id]', { ...params, id: project.id })}
									class="font-medium after:absolute after:inset-0 focus-visible:outline-none"
								>
									{project.name}
								</a>
								{#if project.description}
									<p class="truncate text-xs text-muted-foreground">{project.description}</p>
								{/if}
							</td>
							<td class="hidden px-4 py-3 sm:table-cell">
								{#if project.status === 'archived'}
									<Badge>Archived</Badge>
								{:else}
									<Badge variant="success">Active</Badge>
								{/if}
							</td>
							<td class="hidden px-4 py-3 whitespace-nowrap text-muted-foreground md:table-cell">
								<RelativeTime date={project.createdAt} />
							</td>
							<td class="px-4 py-3 text-right whitespace-nowrap text-muted-foreground">
								<RelativeTime date={project.updatedAt} />
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<div class="mt-4">
			<Pagination
				page={data.projects.page}
				pageCount={data.projects.pageCount}
				total={data.projects.total}
				pageSize={data.projects.pageSize}
				href={(page) => listHref({ page })}
				label="Projects pages"
			/>
		</div>
	{/if}
</div>
