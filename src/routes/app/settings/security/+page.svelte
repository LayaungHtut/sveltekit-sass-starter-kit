<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { auditActionLabel } from '$lib/config/audit';
	import { Monitor } from '$lib/components/icons';
	import Seo from '$lib/components/Seo.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import Pagination from '$lib/components/ui/Pagination.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import RelativeTime from '$lib/components/ui/RelativeTime.svelte';
	import TextField from '$lib/components/ui/TextField.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';
	import { describeUserAgent, formatDateTime } from '$lib/utils/format';

	let { data, form } = $props();
	const password = new FormAction();
	const sessionAction = new FormAction({ toastErrors: true });
	const errors = $derived(form?.errors);
	const otherSessions = $derived(data.sessions.filter((s) => !s.current).length);
</script>

<Seo title="Security" noindex />

<form method="POST" action="?/changePassword" use:enhance={password.enhance} novalidate>
	<Panel
		title="Change password"
		description="Changing your password signs you out on every other device."
	>
		<div class="space-y-4">
			<FormMessage message={errors ? null : form?.message} />
			<input type="hidden" name="username" autocomplete="username" value={data.user.email} />
			<TextField
				label="Current password"
				name="currentPassword"
				type="password"
				autocomplete="current-password"
				required
				errors={errors?.currentPassword}
			/>
			<div class="grid gap-4 sm:grid-cols-2">
				<TextField
					label="New password"
					name="newPassword"
					type="password"
					autocomplete="new-password"
					required
					minlength={data.passwordMinLength}
					hint="At least {data.passwordMinLength} characters."
					errors={errors?.newPassword}
				/>
				<TextField
					label="Confirm new password"
					name="confirmPassword"
					type="password"
					autocomplete="new-password"
					required
					errors={errors?.confirmPassword}
				/>
			</div>
		</div>
		{#snippet footer()}
			<Button type="submit" loading={password.pending}>Change password</Button>
		{/snippet}
	</Panel>
</form>

<Panel title="Active sessions" description="Devices currently signed in to your account.">
	{#snippet headerActions()}
		{#if otherSessions > 0}
			<form method="POST" action="?/revokeOthers" use:enhance={sessionAction.enhance}>
				<Button type="submit" variant="outline" size="sm">Sign out other sessions</Button>
			</form>
		{/if}
	{/snippet}
	<ul class="-mx-5 -my-5 divide-y divide-border">
		{#each data.sessions as session (session.id)}
			<li class="flex flex-wrap items-center gap-3 px-5 py-3">
				<Monitor class="size-5 text-muted-foreground" aria-hidden="true" />
				<div class="min-w-0 flex-1">
					<p class="flex items-center gap-2 text-sm font-medium">
						{describeUserAgent(session.userAgent)}
						{#if session.current}<Badge variant="success">This device</Badge>{/if}
					</p>
					<p class="text-xs text-muted-foreground">
						{session.ipAddress ?? 'Unknown IP'} · signed in <RelativeTime
							date={session.createdAt}
						/> · active
						<RelativeTime date={session.lastSeenAt} />
					</p>
				</div>
				{#if !session.current}
					<form method="POST" action="?/revokeSession" use:enhance={sessionAction.enhance}>
						<input type="hidden" name="id" value={session.id} />
						<Button type="submit" variant="ghost" size="sm">Sign out</Button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
</Panel>

<Panel title="Security log" description="Sign-ins and account changes. Times are in UTC.">
	{#if data.events.items.length === 0}
		<p class="text-sm text-muted-foreground">No events yet.</p>
	{:else}
		<ul class="-mx-5 -mt-5 divide-y divide-border">
			{#each data.events.items as event (event.id)}
				<li
					class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-2.5 text-sm"
				>
					<span class={[event.action === 'auth.login_failed' && 'text-destructive']}>
						{auditActionLabel(event.action)}
					</span>
					<span class="text-xs text-muted-foreground">
						{event.ipAddress ?? 'unknown IP'} · {describeUserAgent(event.userAgent)} · {formatDateTime(
							event.createdAt
						)}
					</span>
				</li>
			{/each}
		</ul>
		<div class="mt-4">
			<Pagination
				page={data.events.page}
				pageCount={data.events.pageCount}
				total={data.events.total}
				pageSize={data.events.pageSize}
				href={(page) => resolve(`/app/settings/security?page=${page}`)}
				label="Security log pages"
			/>
		</div>
	{/if}
</Panel>
