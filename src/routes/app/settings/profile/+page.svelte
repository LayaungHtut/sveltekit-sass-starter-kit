<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Upload } from '$lib/components/icons';
	import Seo from '$lib/components/Seo.svelte';
	import Avatar from '$lib/components/ui/Avatar.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import FormMessage from '$lib/components/ui/FormMessage.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import TextField from '$lib/components/ui/TextField.svelte';
	import { FormAction } from '$lib/forms/submit.svelte';

	let { data, form } = $props();
	const saveProfile = new FormAction({ reset: false });
	const upload = new FormAction({ toastErrors: true });
	const removePhoto = new FormAction({ toastErrors: true });

	let fileInput: HTMLInputElement | undefined = $state();
	let uploadForm: HTMLFormElement | undefined = $state();
	const errors = $derived(form?.errors);
</script>

<Seo title="Profile" noindex />

<Panel
	title="Profile photo"
	description="Shown to people in your organizations. PNG, JPEG, WebP or GIF up to 1 MB."
>
	<div class="flex flex-wrap items-center gap-4">
		<Avatar name={data.user.name} src={data.user.avatarUrl} size="lg" />
		{#if data.uploadsEnabled}
			<form
				bind:this={uploadForm}
				method="POST"
				action="?/avatar"
				enctype="multipart/form-data"
				use:enhance={upload.enhance}
				class="flex flex-wrap items-center gap-2"
			>
				<input
					bind:this={fileInput}
					type="file"
					name="avatar"
					accept="image/png,image/jpeg,image/webp,image/gif"
					class="sr-only"
					id="avatar-input"
					aria-label="Choose a profile photo"
					onchange={() => uploadForm?.requestSubmit()}
				/>
				<Button variant="outline" onclick={() => fileInput?.click()} loading={upload.pending}>
					<Upload aria-hidden="true" /> Upload photo
				</Button>
				<noscript><Button type="submit" variant="outline">Save photo</Button></noscript>
			</form>
			{#if data.user.avatarUrl}
				<form method="POST" action="?/removeAvatar" use:enhance={removePhoto.enhance}>
					<Button type="submit" variant="ghost" loading={removePhoto.pending}>Remove</Button>
				</form>
			{/if}
		{:else}
			<p class="text-sm text-muted-foreground">Uploads are disabled on this installation.</p>
		{/if}
	</div>
</Panel>

<form method="POST" action="?/profile" use:enhance={saveProfile.enhance} novalidate>
	<Panel title="Personal information">
		<div class="space-y-5">
			<FormMessage message={errors ? null : form?.message} />
			<TextField
				label="Full name"
				name="name"
				autocomplete="name"
				required
				maxlength={80}
				value={form?.values?.name ?? data.user.name}
				errors={errors?.name}
			/>
			<div class="space-y-1.5">
				<p class="text-sm font-medium">Email</p>
				<p class="text-sm text-muted-foreground">
					{data.user.email} ·
					<a
						href={resolve('/app/settings/account')}
						class="text-primary underline underline-offset-2">Change email</a
					>
				</p>
			</div>
		</div>
		{#snippet footer()}
			<Button type="submit" loading={saveProfile.pending}>Save</Button>
		{/snippet}
	</Panel>
</form>
