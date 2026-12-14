<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { LOCALE_LABELS, SUPPORTED_LOCALES, t, type Locale } from '$lib/i18n';

	interface Props {
		locale: Locale;
		class?: string;
	}

	let { locale, class: className = '' }: Props = $props();
	let saving = $state(false);

	async function onChange(event: Event) {
		const next = (event.currentTarget as HTMLSelectElement).value as Locale;
		if (next === locale) return;
		saving = true;
		try {
			const res = await fetch(resolve('/api/locale'), {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ locale: next })
			});
			if (res.ok) {
				document.documentElement.lang = next;
				await invalidateAll();
			}
		} finally {
			saving = false;
		}
	}
</script>

<label class={['inline-flex items-center gap-1.5 text-xs text-muted-foreground', className]}>
	<span class="sr-only">{t(locale, 'common.language')}</span>
	<select
		aria-label={t(locale, 'common.language')}
		value={locale}
		disabled={saving}
		onchange={onChange}
		class="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground transition-colors hover:bg-accent focus:ring-2 focus:ring-ring focus:outline-none"
	>
		{#each SUPPORTED_LOCALES as code (code)}
			<option value={code}>{LOCALE_LABELS[code]}</option>
		{/each}
	</select>
</label>
