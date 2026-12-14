<script lang="ts">
	import { resolve } from '$app/paths';
	import { hasPermission } from '$lib/authz/permissions';
	import { Check, CreditCard, ExternalLink } from '$lib/components/icons';
	import Seo from '$lib/components/Seo.svelte';
	import Alert from '$lib/components/ui/Alert.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import { formatDate } from '$lib/utils/format';

	let { data, form } = $props();
	const canManage = $derived(hasPermission(data.role, 'billing:manage'));

	const usageRows = $derived([
		{ label: 'Active projects', used: data.usage.projects, limit: data.limits.projects },
		{
			label: 'Members & pending invitations',
			used: data.usage.members,
			limit: data.limits.members
		},
		{ label: 'Active API keys', used: data.usage.apiKeys, limit: data.limits.apiKeys }
	]);

	const statusLabel: Record<string, string> = {
		active: 'Active',
		trialing: 'Trial',
		past_due: 'Payment past due',
		unpaid: 'Unpaid',
		canceled: 'Canceled',
		incomplete: 'Incomplete',
		incomplete_expired: 'Expired',
		paused: 'Paused'
	};
</script>

<Seo title="Billing · {data.organization.name}" noindex />

<div class="max-w-4xl space-y-6">
	{#if data.checkout === 'success'}
		<Alert variant="info" title="Checkout completed" role="status">
			Your plan updates automatically as soon as the payment provider confirms the subscription
			(usually within a few seconds). Refresh this page if it still shows the previous plan.
		</Alert>
	{:else if data.checkout === 'canceled'}
		<Alert variant="info" role="status">Checkout was canceled. You have not been charged.</Alert>
	{/if}

	<FormMessage message={form?.message} />

	{#if !data.provider.configured}
		<Alert variant="warning" title="Billing is not configured">
			No payment provider is set up for this installation, so upgrades through checkout are
			unavailable. Organizations without a subscription use the free plan; administrators can grant
			plans manually. See
			<a href={resolve('/docs/billing')} class="font-medium underline">the billing guide</a>.
		</Alert>
	{/if}

	<Panel title="Current plan">
		<div class="flex flex-wrap items-start justify-between gap-4">
			<div>
				<p class="flex items-center gap-2 text-lg font-semibold">
					{data.plan.name}
					{#if data.subscription}
						<Badge
							variant={['active', 'trialing'].includes(data.subscription.status)
								? 'success'
								: 'warning'}
						>
							{statusLabel[data.subscription.status] ?? data.subscription.status}
						</Badge>
					{/if}
				</p>
				<p class="mt-1 text-sm text-muted-foreground">{data.plan.description}</p>
				{#if data.subscription?.provider === 'manual'}
					<p class="mt-2 text-sm text-muted-foreground">Granted manually by an administrator.</p>
				{:else if data.subscription?.currentPeriodEnd}
					<p class="mt-2 text-sm text-muted-foreground">
						{data.subscription.cancelAtPeriodEnd ? 'Ends' : 'Renews'} on {formatDate(
							data.subscription.currentPeriodEnd
						)}.
					</p>
				{/if}
				{#if data.subscription?.status === 'past_due'}
					<p class="mt-2 text-sm text-destructive">
						The last payment failed. Update your payment method to keep your plan.
					</p>
				{/if}
			</div>
			{#if canManage && data.provider.configured && data.subscription?.hasCustomer && data.subscription.provider === data.provider.name}
				<form method="POST" action="?/portal">
					<Button type="submit" variant="outline">
						<ExternalLink aria-hidden="true" /> Manage billing
					</Button>
				</form>
			{/if}
		</div>

		<dl class="mt-6 grid gap-4 sm:grid-cols-3">
			{#each usageRows as row (row.label)}
				{@const pct = row.limit ? Math.min(100, Math.round((row.used / row.limit) * 100)) : 0}
				<div class="rounded-md border border-border p-3">
					<dt class="text-xs text-muted-foreground">{row.label}</dt>
					<dd class="mt-1 text-sm font-medium tabular-nums">
						{row.used}{row.limit === null ? '' : ` of ${row.limit}`}
						{#if row.limit === null}<span class="font-normal text-muted-foreground">
								· unlimited</span
							>{/if}
					</dd>
					{#if row.limit !== null}
						<div class="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
							<div
								class={['h-full rounded-full', pct >= 100 ? 'bg-destructive' : 'bg-primary']}
								style:width="{pct}%"
							></div>
						</div>
					{/if}
				</div>
			{/each}
		</dl>
	</Panel>

	<Panel
		title="Plans"
		description="Prices are configured in your payment provider and shown at checkout."
	>
		<ul class="grid gap-4 sm:grid-cols-2">
			{#each data.plans as plan (plan.id)}
				{@const current = plan.id === data.plan.id}
				<li
					class={[
						'flex flex-col rounded-lg border p-4',
						current ? 'border-primary' : 'border-border'
					]}
				>
					<p class="flex items-center gap-2 font-semibold">
						{plan.name}
						{#if current}<Badge variant="primary">Current plan</Badge>{/if}
					</p>
					<p class="mt-1 text-sm text-muted-foreground">{plan.description}</p>
					<ul class="mt-3 flex-1 space-y-1.5 text-sm">
						{#each plan.highlights as highlight (highlight)}
							<li class="flex items-center gap-2">
								<Check class="size-4 text-primary" aria-hidden="true" />{highlight}
							</li>
						{/each}
					</ul>
					{#if plan.paid && !current}
						<div class="mt-4">
							{#if !canManage}
								<p class="text-xs text-muted-foreground">Only owners can change the plan.</p>
							{:else if !data.provider.configured}
								<Button disabled class="w-full">Upgrade unavailable</Button>
							{:else}
								<form method="POST" action="?/checkout">
									<input type="hidden" name="planId" value={plan.id} />
									<Button type="submit" class="w-full">
										<CreditCard aria-hidden="true" /> Upgrade to {plan.name}
									</Button>
								</form>
							{/if}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</Panel>
</div>
