<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { MailCheck } from '$lib/components/icons';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { email, devMailbox }: { email: string; devMailbox: boolean } = $props();
	const resend = new FormAction();
</script>

<div
	class="flex flex-col gap-2 border-b border-border bg-warning-soft px-4 py-2.5 text-sm text-warning-soft-foreground sm:flex-row sm:items-center sm:px-6 lg:px-8"
>
	<p class="flex flex-1 items-center gap-2">
		<MailCheck class="size-4 shrink-0" aria-hidden="true" />
		<span
			>Verify <strong>{email}</strong> to accept invitations and receive email notifications.</span
		>
	</p>
	<div class="flex items-center gap-3">
		{#if devMailbox}
			<a href={resolve('/dev/mailbox')} class="font-medium underline-offset-2 hover:underline">
				Open dev mailbox
			</a>
		{/if}
		<form
			method="POST"
			action="/app/settings/account?/resendVerification"
			use:enhance={resend.enhance}
		>
			<button
				type="submit"
				class="font-medium underline underline-offset-2 disabled:opacity-60"
				disabled={resend.pending}
			>
				{resend.pending ? 'Sending…' : 'Resend email'}
			</button>
		</form>
	</div>
</div>
