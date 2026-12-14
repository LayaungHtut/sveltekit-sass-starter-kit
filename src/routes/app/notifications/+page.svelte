<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Bell, CheckCheck, Settings } from '$lib/components/icons';
	import Seo from '$lib/components/Seo.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import EmptyState from '$lib/components/ui/EmptyState.svelte';
	import PageHeader from '$lib/components/ui/PageHeader.svelte';
	import Pagination from '$lib/components/ui/Pagination.svelte';
	import RelativeTime from '$lib/components/ui/RelativeTime.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';
	import { buildQuery } from '$lib/utils/query';

	let { data } = $props();
	const markAll = new FormAction();
	const markOne = new FormAction();

	const tabs = [
		{ value: 'all', label: 'All' },
		{ value: 'unread', label: 'Unread' }
	] as const;

	function pageHref(page: number) {
		const qs = buildQuery({ filter: data.query.filter, page }, { filter: 'all', page: 1 });
		return resolve(qs ? `/app/notifications?${qs}` : '/app/notifications');
	}
</script>

<Seo title="Notifications" noindex />

<div class="max-w-3xl">
	<PageHeader title="Notifications">
		{#snippet actions()}
			<Button variant="ghost" href={resolve('/app/settings/notifications')}>
				<Settings aria-hidden="true" /> Preferences
			</Button>
			<form method="POST" action="?/markAllRead" use:enhance={markAll.enhance}>
				<Button type="submit" variant="outline" loading={markAll.pending}>
					<CheckCheck aria-hidden="true" /> Mark all as read
				</Button>
			</form>
		{/snippet}
	</PageHeader>

	<nav aria-label="Filter notifications" class="mb-4 flex gap-1 text-sm">
		{#each tabs as tab (tab.value)}
			{@const active = data.query.filter === tab.value}
			<a
				href={resolve(
					tab.value === 'all' ? '/app/notifications' : '/app/notifications?filter=unread'
				)}
				aria-current={active ? 'page' : undefined}
				class={[
					'rounded-md px-3 py-1.5 font-medium',
					active ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground'
				]}>{tab.label}</a
			>
		{/each}
	</nav>

	{#if data.notifications.items.length === 0}
		<EmptyState
			icon={Bell}
			title={data.query.filter === 'unread' ? 'You’re all caught up' : 'No notifications yet'}
			description="Invitations, membership changes and security events will show up here."
		/>
	{:else}
		<ul class="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
			{#each data.notifications.items as notification (notification.id)}
				{@const unread = !notification.readAt}
				<li class={['flex gap-3 px-4 py-3', unread && 'bg-primary-soft/40']}>
					<span
						class={['mt-2 size-2 shrink-0 rounded-full', unread ? 'bg-primary' : 'bg-transparent']}
						aria-hidden="true"
					></span>
					<div class="min-w-0 flex-1">
						<p class="text-sm font-medium">
							{#if notification.link}
								<a
									href={resolve('/app/notifications/[id]', { id: notification.id })}
									class="hover:underline"
								>
									{notification.title}
								</a>
							{:else}
								{notification.title}
							{/if}
							{#if unread}<span class="sr-only">(unread)</span>{/if}
						</p>
						{#if notification.body}<p class="mt-0.5 text-sm text-muted-foreground">
								{notification.body}
							</p>{/if}
						<p class="mt-1 text-xs text-muted-foreground">
							<RelativeTime date={notification.createdAt} />
						</p>
					</div>
					{#if unread}
						<form method="POST" action="?/markRead" use:enhance={markOne.enhance}>
							<input type="hidden" name="id" value={notification.id} />
							<button
								type="submit"
								class="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
								title="Mark as read"
							>
								<CheckCheck class="size-4" aria-hidden="true" /><span class="sr-only"
									>Mark as read</span
								>
							</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
		<div class="mt-4">
			<Pagination
				page={data.notifications.page}
				pageCount={data.notifications.pageCount}
				total={data.notifications.total}
				pageSize={data.notifications.pageSize}
				href={pageHref}
				label="Notification pages"
			/>
		</div>
	{/if}
</div>
