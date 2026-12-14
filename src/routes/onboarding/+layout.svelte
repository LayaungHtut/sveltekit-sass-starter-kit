<script lang="ts">
	import { page } from '$app/state';
	import Logo from '$lib/components/brand/Logo.svelte';
	import { Check } from '$lib/components/icons';
	import ThemeToggle from '$lib/components/ui/ThemeToggle.svelte';

	let { children } = $props();

	const steps = [
		{ route: '/onboarding', label: 'Workspace' },
		{ route: '/onboarding/profile', label: 'Profile' },
		{ route: '/onboarding/project', label: 'First project' }
	];
	const current = $derived(
		Math.max(
			0,
			steps.findIndex((step) => step.route === page.route.id)
		)
	);
</script>

<div class="flex min-h-dvh flex-col bg-subtle">
	<header class="flex items-center justify-between px-6 py-5">
		<Logo />
		<div class="flex items-center gap-3">
			<ThemeToggle />
			<form method="POST" action="/logout">
				<button type="submit" class="text-sm text-muted-foreground hover:text-foreground"
					>Sign out</button
				>
			</form>
		</div>
	</header>
	<main id="main" class="mx-auto w-full max-w-lg flex-1 px-4 pt-4 pb-16">
		<ol class="mb-8 flex items-center gap-2 text-xs" aria-label="Setup progress">
			{#each steps as step, index (step.route)}
				<li
					class="flex flex-1 items-center gap-2"
					aria-current={index === current ? 'step' : undefined}
				>
					<span
						class={[
							'flex size-6 shrink-0 items-center justify-center rounded-full font-semibold',
							index < current && 'bg-primary text-primary-foreground',
							index === current && 'border-2 border-primary text-primary',
							index > current && 'border border-border text-muted-foreground'
						]}
					>
						{#if index < current}<Check class="size-3.5" aria-hidden="true" />{:else}{index +
								1}{/if}
					</span>
					<span class={['truncate', index === current ? 'font-medium' : 'text-muted-foreground']}
						>{step.label}</span
					>
					{#if index < steps.length - 1}<span class="h-px flex-1 bg-border" aria-hidden="true"
						></span>{/if}
				</li>
			{/each}
		</ol>
		<div class="rounded-xl border border-border bg-surface p-6 shadow-sm sm:p-8">
			{@render children()}
		</div>
	</main>
</div>
