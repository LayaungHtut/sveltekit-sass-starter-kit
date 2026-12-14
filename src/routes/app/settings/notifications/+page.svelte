<script lang="ts">
	import { enhance } from '$app/forms';
	import Seo from '$lib/components/Seo.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data } = $props();
	const save = new FormAction({ reset: false });
</script>

<Seo title="Notifications" noindex />

<form method="POST" use:enhance={save.enhance}>
	<Panel
		title="Notification preferences"
		description="Choose how you hear about activity. Emails are only sent to a verified address. Security-critical emails (password resets, email changes) are always sent."
	>
		<table class="w-full text-sm">
			<caption class="sr-only">Notification delivery by category</caption>
			<thead class="text-left text-xs text-muted-foreground">
				<tr>
					<th scope="col" class="pb-2 font-medium">Category</th>
					<th scope="col" class="w-20 pb-2 text-center font-medium">In-app</th>
					<th scope="col" class="w-20 pb-2 text-center font-medium">Email</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-border border-t border-border">
				{#each data.categories as category (category.name)}
					<tr>
						<th scope="row" class="py-3 pr-4 text-left font-normal">
							<span class="block font-medium">{category.label}</span>
							<span class="block text-xs text-muted-foreground">{category.description}</span>
						</th>
						<td class="text-center">
							<input
								type="checkbox"
								name="{category.name}.inApp"
								checked={category.inApp}
								aria-label="{category.label}: in-app"
								class="rounded border-input text-primary focus:ring-ring"
							/>
						</td>
						<td class="text-center">
							<input
								type="checkbox"
								name="{category.name}.email"
								checked={category.email}
								aria-label="{category.label}: email"
								class="rounded border-input text-primary focus:ring-ring"
							/>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#snippet footer()}
			<Button type="submit" loading={save.pending}>Save preferences</Button>
		{/snippet}
	</Panel>
</form>
