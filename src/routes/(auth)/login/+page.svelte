<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import AuthCard from '$lib/components/auth/AuthCard.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import TextField from '$lib/components/ui/TextField.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();

	let email = $derived(form?.values?.email ?? '');
	let password = $state('');
	const submit = new FormAction({ reset: false });

	const registerHref = $derived(
		data.redirectTo === '/app'
			? resolve('/register')
			: resolve(`/register?redirectTo=${encodeURIComponent(data.redirectTo)}`)
	);
</script>

<Seo title="Sign in" description="Sign in to your account." />

<AuthCard title="Sign in" description="Welcome back. Enter your details to continue.">
	<form method="POST" use:enhance={submit.enhance} class="space-y-4" novalidate>
		<FormMessage message={form?.message} />
		<input type="hidden" name="redirectTo" value={data.redirectTo} />
		<TextField
			label="Email"
			name="email"
			type="email"
			autocomplete="email"
			required
			bind:value={email}
			errors={form?.errors?.email}
		/>
		<TextField
			label="Password"
			name="password"
			type="password"
			autocomplete="current-password"
			required
			bind:value={password}
			errors={form?.errors?.password}
		>
			{#snippet labelAside()}
				<a
					href={resolve('/forgot-password')}
					class="text-xs font-medium text-primary hover:underline"
				>
					Forgot password?
				</a>
			{/snippet}
		</TextField>
		<Button type="submit" class="w-full" loading={submit.pending}>Sign in</Button>
	</form>

	{#if data.oauthProviders.google || data.oauthProviders.github}
		<div class="relative my-5">
			<div class="absolute inset-0 flex items-center" aria-hidden="true">
				<div class="w-full border-t border-border"></div>
			</div>
			<div class="relative flex justify-center text-xs uppercase">
				<span class="bg-card px-2 text-muted-foreground">Or continue with</span>
			</div>
		</div>
		<div class="grid gap-2">
			{#if data.oauthProviders.google}
				<Button
					variant="outline"
					class="w-full"
					href={resolve('/auth/oauth/[provider]', { provider: 'google' })}
				>
					Continue with Google
				</Button>
			{/if}
			{#if data.oauthProviders.github}
				<Button
					variant="outline"
					class="w-full"
					href={resolve('/auth/oauth/[provider]', { provider: 'github' })}
				>
					Continue with GitHub
				</Button>
			{/if}
		</div>
	{/if}

	{#if data.demo}
		<div class="mt-6 rounded-md border border-dashed border-border p-3 text-xs">
			<p class="font-medium">Development seed accounts</p>
			<p class="mt-0.5 text-muted-foreground">
				Fictional users created by <code>npm run db:seed</code>. Password:
				<code class="font-mono">{data.demo.password}</code>
			</p>
			<ul class="mt-2 space-y-1">
				{#each data.demo.accounts as account (account.email)}
					<li class="flex items-center justify-between gap-2">
						<span class="truncate"><span class="font-mono">{account.email}</span></span>
						<button
							type="button"
							class="shrink-0 rounded px-1.5 py-0.5 font-medium text-primary hover:bg-primary-soft"
							onclick={() => {
								email = account.email;
								password = data.demo?.password ?? '';
							}}
						>
							Use<span class="sr-only"> {account.email}</span>
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#snippet footer()}
		New here? <a href={registerHref} class="font-medium text-primary hover:underline"
			>Create an account</a
		>
	{/snippet}
</AuthCard>
