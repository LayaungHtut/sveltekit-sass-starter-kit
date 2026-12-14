<script lang="ts">
	import { auditActionLabel } from '$lib/config/audit';
	import RelativeTime from '$lib/components/ui/RelativeTime.svelte';

	interface Props {
		entry: {
			action: string;
			actorLabel: string;
			metadata: Record<string, unknown>;
			createdAt: Date | string;
		};
	}
	let { entry }: Props = $props();

	/** The most useful detail from the metadata, e.g. the project or member name. */
	const subject = $derived.by(() => {
		const m = entry.metadata;
		for (const key of ['name', 'member', 'email']) {
			if (typeof m[key] === 'string') return m[key] as string;
		}
		return null;
	});
</script>

<div class="flex items-start gap-3 text-sm">
	<span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true"></span>
	<div class="min-w-0 flex-1">
		<p class="truncate">
			<span class="font-medium">{auditActionLabel(entry.action)}</span>
			{#if subject}<span class="text-muted-foreground"> · {subject}</span>{/if}
		</p>
		<p class="truncate text-xs text-muted-foreground">
			{entry.actorLabel} · <RelativeTime date={entry.createdAt} />
		</p>
	</div>
</div>
