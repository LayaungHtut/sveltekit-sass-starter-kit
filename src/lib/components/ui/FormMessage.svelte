<script lang="ts">
	import { page } from '$app/state';
	import Alert from './Alert.svelte';

	/**
	 * Form-level error returned by an action (`form.message`), announced to screen readers.
	 * Only shown for failed submissions — successful actions may also return a `message`
	 * (displayed as a toast instead).
	 */
	let { message }: { message?: string | null } = $props();
</script>

{#if message && page.status >= 400}
	<Alert variant="error" role="alert">{message}</Alert>
{/if}
