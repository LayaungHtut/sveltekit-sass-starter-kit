<script lang="ts">
	import { resolve } from '$app/paths';
	import Logo from '$lib/components/brand/Logo.svelte';
	import { Inbox } from '$lib/components/icons';
	import Seo from '$lib/components/Seo.svelte';
	import Alert from '$lib/components/ui/Alert.svelte';
	import EmptyState from '$lib/components/ui/EmptyState.svelte';
	import RelativeTime from '$lib/components/ui/RelativeTime.svelte';

	let { data } = $props();

	/** Links in the plain-text body, so flows can be followed without rendering email HTML. */
	const links = $derived(
		data.selected ? [...new Set(data.selected.text.match(/https?:\/\/[^\s)]+/g) ?? [])] : []
	);
</script>

<Seo title="Dev mailbox" noindex />

<div class="flex min-h-dvh flex-col">
	<header class="flex items-center justify-between border-b border-border px-6 py-3">
		<div class="flex items-center gap-3">
			<a href={resolve('/app')}><Logo /></a>
			<span
				class="rounded bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning-soft-foreground"
			>
				Development mailbox
			</span>
		</div>
		<a href={resolve('/app')} class="text-sm text-muted-foreground hover:text-foreground"
			>Back to app</a
		>
	</header>

	<main id="main" class="grid flex-1 md:grid-cols-[20rem_1fr]">
		<nav aria-label="Messages" class="border-b border-border md:border-r md:border-b-0">
			{#if data.messages.length === 0}
				<div class="p-6">
					<EmptyState
						icon={Inbox}
						title="No emails yet"
						description="Emails sent by the app appear here."
					/>
				</div>
			{:else}
				<ul class="divide-y divide-border">
					{#each data.messages as message (message.id)}
						{@const active = data.selected?.id === message.id}
						<li>
							<a
								href={resolve(`/dev/mailbox?id=${message.id}`)}
								aria-current={active ? 'true' : undefined}
								class={['block px-4 py-3 hover:bg-accent/60', active && 'bg-accent']}
							>
								<p class="truncate text-sm font-medium">{message.subject}</p>
								<p class="truncate text-xs text-muted-foreground">
									{message.to} · <RelativeTime date={message.createdAt} />
								</p>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</nav>

		<section class="min-w-0 p-6" aria-label="Message">
			<Alert variant="warning" class="mb-6">
				These emails were not delivered. Configure <code>EMAIL_PROVIDER</code> (resend or postmark) for
				real delivery.
			</Alert>
			{#if data.selected}
				<h1 class="text-lg font-semibold">{data.selected.subject}</h1>
				<dl class="mt-2 grid grid-cols-[4rem_1fr] gap-1 text-sm">
					<dt class="text-muted-foreground">From</dt>
					<dd>{data.selected.from}</dd>
					<dt class="text-muted-foreground">To</dt>
					<dd>{data.selected.to}</dd>
				</dl>
				{#if links.length > 0}
					<div class="mt-4">
						<p class="text-sm font-medium">Links</p>
						<ul class="mt-1 space-y-1">
							{#each links as link (link)}
								<li>
									<a
										href={link}
										rel="external"
										class="text-sm break-all text-primary hover:underline">{link}</a
									>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
				<pre
					class="mt-6 overflow-x-auto rounded-lg border border-border bg-muted p-4 font-sans text-sm whitespace-pre-wrap">{data
						.selected.text}</pre>
			{/if}
		</section>
	</main>
</div>
