<script lang="ts">
	import { formatDateTime, formatRelative } from '$lib/utils/format';

	let { date }: { date: Date | string } = $props();
	const value = $derived(typeof date === 'string' ? new Date(date) : date);
</script>

<time datetime={value.toISOString()} title={formatDateTime(value)}>{formatRelative(value)}</time>
