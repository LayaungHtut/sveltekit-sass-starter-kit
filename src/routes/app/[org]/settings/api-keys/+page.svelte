<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { API_SCOPE_NAMES, API_SCOPES } from '$lib/authz/api-scopes';
	import { KeyRound, Plus, TriangleAlert } from '$lib/components/icons';
	import Seo from '$lib/components/Seo.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import CopyButton from '$lib/components/ui/CopyButton.svelte';
	import Dialog from '$lib/components/ui/Dialog.svelte';
	import EmptyState from '$lib/components/ui/EmptyState.svelte';
	import FormField from '$lib/components/ui/FormField.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import RelativeTime from '$lib/components/ui/RelativeTime.svelte';
	import TextField from '$lib/components/ui/TextField.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';
	import { formatDate } from '$lib/utils/format';

	let { data, form } = $props();

	let createOpen = $state(false);
	let revoking = $state<{ id: string; name: string } | null>(null);
	let revokeOpen = $state(false);
	let dismissedSecret = $state<string | null>(null);

	const create = new FormAction({ onSuccess: () => (createOpen = false) });
	const revoke = new FormAction({ toastErrors: true, onSuccess: () => (revokeOpen = false) });

	const created = $derived(form && 'created' in form ? form.created : null);
	const errors = $derived(form && 'errors' in form ? form.errors : undefined);
	const now = new Date();
	const activeCount = $derived(
		data.keys.filter((k) => !k.revokedAt && (!k.expiresAt || new Date(k.expiresAt) > now)).length
	);
	const atLimit = $derived(data.limit !== null && activeCount >= data.limit);

	function status(key: (typeof data.keys)[number]) {
		if (key.revokedAt) return { label: 'Revoked', variant: 'danger' as const };
		if (key.expiresAt && new Date(key.expiresAt) <= now)
			return { label: 'Expired', variant: 'warning' as const };
		return { label: 'Active', variant: 'success' as const };
	}
</script>

<Seo title="API keys · {data.organization.name}" noindex />

<div class="space-y-6">
	{#if created && dismissedSecret !== created.secret}
		<section
			aria-labelledby="new-key-heading"
			class="space-y-3 rounded-lg border border-warning-soft-foreground/30 bg-warning-soft p-5 text-warning-soft-foreground"
		>
			<h2 id="new-key-heading" class="flex items-center gap-2 text-sm font-semibold">
				<TriangleAlert class="size-4" aria-hidden="true" /> Copy your new API key now
			</h2>
			<p class="text-sm">
				This is the only time the key for “{created.name}” is shown. Store it in a secret manager.
				If you lose it, revoke it and create a new one.
			</p>
			<div class="flex flex-col gap-2 sm:flex-row sm:items-center">
				<code
					class="flex-1 rounded-md border border-border bg-surface px-3 py-2 font-mono text-sm break-all text-foreground select-all"
					>{created.secret}</code
				>
				<div class="flex gap-2">
					<CopyButton value={created.secret} />
					<Button size="sm" variant="outline" onclick={() => (dismissedSecret = created.secret)}
						>Done</Button
					>
				</div>
			</div>
		</section>
	{/if}

	<Panel
		title="API keys"
		description="Keys authenticate requests to {data.apiBase} on behalf of this organization. Treat them like passwords."
	>
		{#snippet headerActions()}
			<Button size="sm" onclick={() => (createOpen = true)} disabled={atLimit}>
				<Plus aria-hidden="true" /> Create key
			</Button>
		{/snippet}

		{#if data.limit !== null}
			<p class="mb-4 text-sm text-muted-foreground">
				{activeCount} of {data.limit} active keys on your plan.
			</p>
		{/if}

		{#if data.keys.length === 0}
			<EmptyState
				icon={KeyRound}
				title="No API keys yet"
				description="Create a key to access projects programmatically. See the API docs for examples."
			>
				<Button variant="outline" size="sm" href={resolve('/docs/api')}>Read the API docs</Button>
			</EmptyState>
		{:else}
			<ul class="-mx-5 divide-y divide-border border-t border-border">
				{#each data.keys as key (key.id)}
					{@const state = status(key)}
					<li class="flex flex-wrap items-start gap-3 px-5 py-3">
						<div class="min-w-0 flex-1 space-y-1">
							<p class="flex flex-wrap items-center gap-2 text-sm font-medium">
								{key.name}
								<Badge variant={state.variant}>{state.label}</Badge>
							</p>
							<p class="font-mono text-xs text-muted-foreground">{key.keyPrefix}…</p>
							<p class="flex flex-wrap gap-1">
								{#each key.scopes as scope (scope)}<Badge>{scope}</Badge>{/each}
							</p>
							<p class="text-xs text-muted-foreground">
								Created <RelativeTime date={key.createdAt} /> by {key.createdByName ??
									'a former member'} ·
								{#if key.lastUsedAt}last used <RelativeTime date={key.lastUsedAt} />{:else}never
									used{/if} ·
								{key.expiresAt ? `expires ${formatDate(key.expiresAt)}` : 'no expiry'}
							</p>
						</div>
						{#if !key.revokedAt}
							<Button
								variant="danger-ghost"
								size="sm"
								onclick={() => {
									revoking = { id: key.id, name: key.name };
									revokeOpen = true;
								}}
							>
								Revoke
							</Button>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</Panel>

	<Panel title="Using the API">
		<p class="text-sm text-muted-foreground">Send the key as a bearer token:</p>
		<pre class="mt-3 overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs"><code
				>curl {data.apiBase}/projects \
  -H "Authorization: Bearer sfk_…"</code
			></pre>
		<p class="mt-3 text-sm">
			<a href={resolve('/docs/api')} class="font-medium text-primary hover:underline"
				>API reference</a
			>
			·
			<a href={resolve('/docs/api-keys')} class="font-medium text-primary hover:underline">
				How keys are secured
			</a>
		</p>
	</Panel>
</div>

<Dialog
	bind:open={createOpen}
	title="Create API key"
	description="The key is shown once after creation."
>
	<form
		id="create-key"
		method="POST"
		action="?/create"
		use:enhance={create.enhance}
		class="space-y-4"
		novalidate
	>
		<FormMessage message={errors ? null : form?.message} />
		<TextField
			label="Name"
			name="name"
			required
			maxlength={64}
			placeholder="e.g. CI deploys"
			errors={errors?.name}
		/>
		<fieldset class="space-y-2">
			<legend class="text-sm font-medium">Scopes</legend>
			{#each API_SCOPE_NAMES as scope (scope)}
				<label class="flex items-start gap-2 text-sm">
					<input
						type="checkbox"
						name="scopes"
						value={scope}
						checked={scope === 'projects:read'}
						class="mt-0.5 rounded border-input text-primary focus:ring-ring"
					/>
					<span
						><code class="font-mono text-xs">{scope}</code>
						<span class="text-muted-foreground">— {API_SCOPES[scope]}</span></span
					>
				</label>
			{/each}
			{#if errors?.scopes}<p class="text-xs font-medium text-destructive">
					{errors.scopes[0]}
				</p>{/if}
		</fieldset>
		<FormField label="Expires" id="expiresIn" errors={errors?.expiresIn}>
			{#snippet children(attrs)}
				<select name="expiresIn" class="input" {...attrs}>
					<option value="30">In 30 days</option>
					<option value="90" selected>In 90 days</option>
					<option value="365">In 1 year</option>
					<option value="never">Never</option>
				</select>
			{/snippet}
		</FormField>
	</form>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (createOpen = false)}>Cancel</Button>
		<Button type="submit" form="create-key" loading={create.pending}>Create key</Button>
	{/snippet}
</Dialog>

<Dialog
	bind:open={revokeOpen}
	title="Revoke “{revoking?.name ?? ''}”?"
	description="Applications using this key will immediately get 401 errors. This cannot be undone."
	dismissible={!revoke.pending}
>
	<form id="revoke-key" method="POST" action="?/revoke" use:enhance={revoke.enhance}>
		<input type="hidden" name="id" value={revoking?.id ?? ''} />
	</form>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (revokeOpen = false)} disabled={revoke.pending}
			>Cancel</Button
		>
		<Button type="submit" form="revoke-key" variant="destructive" loading={revoke.pending}
			>Revoke key</Button
		>
	{/snippet}
</Dialog>
