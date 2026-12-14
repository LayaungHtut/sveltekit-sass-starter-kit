<script lang="ts">
	import { resolve } from '$app/paths';
	import { AUDIT_ACTIONS, AUDIT_ACTION_NAMES, auditActionLabel } from '$lib/config/audit';
	import { Download, Filter, ScrollText } from '$lib/components/icons';
	import Seo from '$lib/components/Seo.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import EmptyState from '$lib/components/ui/EmptyState.svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Pagination from '$lib/components/ui/Pagination.svelte';
	import { formatDateTime } from '$lib/utils/format';
	import { buildQuery } from '$lib/utils/query';
	import { hasPermission } from '$lib/authz/permissions';

	let { data } = $props();
	const params = $derived({ org: data.organization.slug });
	const filtered = $derived(
		Boolean(data.query.action || data.query.actor || data.query.from || data.query.to)
	);

	function pageHref(page: number) {
		const { action, actor, from, to } = data.query;
		const qs = buildQuery({ action, actor, from, to, page }, { page: 1 });
		return resolve(qs ? `/app/[org]/audit-log?${qs}` : '/app/[org]/audit-log', params);
	}

	const actorTone = { user: 'neutral', api_key: 'primary', system: 'warning' } as const;
</script>

<Seo title="Audit log · {data.organization.name}" noindex />

<PageHeader
	title="Audit log"
	description="Security and business events in {data.organization
		.name}. Entries cannot be edited or deleted from the app."
>
	{#snippet actions()}
		{#if hasPermission(data.role, 'organization:export')}
			<Button variant="outline" href={resolve('/app/[org]/export', params)} download>
				<Download aria-hidden="true" /> Export organization data
			</Button>
		{/if}
	{/snippet}
</PageHeader>

<form
	method="GET"
	class="mb-4 grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5"
>
	<label class="space-y-1 text-sm lg:col-span-2">
		<span class="font-medium">Action</span>
		<select name="action" class="input" value={data.query.action ?? ''}>
			<option value="">All actions</option>
			{#each AUDIT_ACTION_NAMES as action (action)}
				<option value={action}>{AUDIT_ACTIONS[action]}</option>
			{/each}
		</select>
	</label>
	<label class="space-y-1 text-sm">
		<span class="font-medium">Actor</span>
		<select name="actor" class="input" value={data.query.actor ?? ''}>
			<option value="">Anyone</option>
			{#each data.actors as actor (actor.id)}
				<option value={actor.id}>{actor.name}</option>
			{/each}
		</select>
	</label>
	<label class="space-y-1 text-sm">
		<span class="font-medium">From</span>
		<input type="date" name="from" class="input" value={data.query.from ?? ''} />
	</label>
	<label class="space-y-1 text-sm">
		<span class="font-medium">To</span>
		<input type="date" name="to" class="input" value={data.query.to ?? ''} />
	</label>
	<div class="flex gap-2 sm:col-span-2 lg:col-span-5">
		<Button type="submit" size="sm"><Filter aria-hidden="true" /> Apply filters</Button>
		{#if filtered}
			<Button variant="ghost" size="sm" href={resolve('/app/[org]/audit-log', params)}>Reset</Button
			>
		{/if}
	</div>
</form>

{#if data.entries.items.length === 0}
	<EmptyState
		icon={ScrollText}
		title={filtered ? 'No matching events' : 'No events yet'}
		description={filtered
			? 'Try a different filter or date range.'
			: 'Actions in this organization will appear here.'}
	/>
{:else}
	<div class="overflow-x-auto rounded-lg border border-border bg-surface">
		<table class="w-full min-w-[640px] text-sm">
			<caption class="sr-only">Audit log entries</caption>
			<thead class="border-b border-border bg-subtle text-left text-xs text-muted-foreground">
				<tr>
					<th scope="col" class="px-4 py-2.5 font-medium">Time (UTC)</th>
					<th scope="col" class="px-4 py-2.5 font-medium">Actor</th>
					<th scope="col" class="px-4 py-2.5 font-medium">Action</th>
					<th scope="col" class="px-4 py-2.5 font-medium">Details</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-border align-top">
				{#each data.entries.items as entry (entry.id)}
					<tr>
						<td class="px-4 py-3 whitespace-nowrap text-muted-foreground"
							>{formatDateTime(entry.createdAt)}</td
						>
						<td class="px-4 py-3">
							<span class="block max-w-48 truncate font-medium">{entry.actorLabel}</span>
							<Badge variant={actorTone[entry.actorType]} class="mt-1">
								{entry.actorType === 'api_key'
									? 'API key'
									: entry.actorType === 'system'
										? 'System'
										: 'User'}
							</Badge>
						</td>
						<td class="px-4 py-3">
							<span class="font-medium">{auditActionLabel(entry.action)}</span>
							<code class="block font-mono text-xs text-muted-foreground">{entry.action}</code>
						</td>
						<td class="px-4 py-3">
							<details class="group">
								<summary class="cursor-pointer text-xs text-primary select-none">
									{entry.resourceType ? `${entry.resourceType}` : 'metadata'}
									{#if entry.ipAddress}<span class="text-muted-foreground">
											· {entry.ipAddress}</span
										>{/if}
								</summary>
								<pre
									class="mt-2 max-w-md overflow-x-auto rounded bg-muted p-2 font-mono text-xs">{JSON.stringify(
										{
											resource: entry.resourceId,
											...entry.metadata,
											userAgent: entry.userAgent ?? undefined
										},
										null,
										2
									)}</pre>
							</details>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<div class="mt-4">
		<Pagination
			page={data.entries.page}
			pageCount={data.entries.pageCount}
			total={data.entries.total}
			pageSize={data.entries.pageSize}
			href={pageHref}
			label="Audit log pages"
		/>
	</div>
{/if}
