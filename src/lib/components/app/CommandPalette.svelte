<script lang="ts">
	import type { Component } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import { hasPermission } from '$lib/authz/permissions';
	import type { FeatureFlags } from '$lib/config/features';
	import {
		Building2,
		CornerDownLeft,
		FolderKanban,
		LoaderCircle,
		LogOut,
		Monitor,
		Moon,
		Plus,
		Search,
		Sun,
		User,
		UserPlus
	} from '$lib/components/icons';
	import { theme } from '$lib/stores/theme.svelte';
	import {
		accountNav,
		organizationNav,
		organizationSettingsNav,
		type OrganizationSummary
	} from './navigation';

	interface Props {
		open: boolean;
		organizations: OrganizationSummary[];
		current: OrganizationSummary | null;
		features: FeatureFlags;
	}
	let { open = $bindable(false), organizations, current, features }: Props = $props();

	interface Command {
		id: string;
		group: string;
		label: string;
		hint?: string;
		keywords?: string;
		icon: Component<{ class?: string }>;
		run: () => void;
	}

	interface SearchResponse {
		projects: { id: string; name: string; status: string }[];
		members: { userId: string; name: string; email: string }[];
	}

	let dialog: HTMLDialogElement | undefined = $state();
	let input: HTMLInputElement | undefined = $state();
	let query = $state('');
	let activeIndex = $state(0);
	let remote = $state.raw<SearchResponse | null>(null);
	let searching = $state(false);
	const listboxId = $props.id();

	const navigate = (href: ResolvedPathname) => () => goto(href);

	const baseCommands = $derived.by((): Command[] => {
		const commands: Command[] = [];
		if (current) {
			const params = { org: current.slug };
			if (hasPermission(current.role, 'project:create')) {
				commands.push({
					id: 'action:new-project',
					group: 'Actions',
					label: 'Create project',
					keywords: 'new add',
					icon: Plus,
					run: navigate(resolve('/app/[org]/projects/new', params))
				});
			}
			if (features.organizations && hasPermission(current.role, 'member:invite')) {
				commands.push({
					id: 'action:invite',
					group: 'Actions',
					label: 'Invite a teammate',
					keywords: 'member add people',
					icon: UserPlus,
					run: navigate(resolve('/app/[org]/members?invite=1', params))
				});
			}
			const seen: string[] = [];
			for (const item of [
				...organizationNav(current, features),
				...organizationSettingsNav(current, features)
			]) {
				// "Settings" and "Settings → General" are the same page; list it once.
				if (seen.includes(item.href)) continue;
				seen.push(item.href);
				commands.push({
					id: `nav:${item.href}`,
					group: current.name,
					label: item.label,
					keywords: item.keywords,
					icon: item.icon,
					run: navigate(item.href)
				});
			}
		}
		for (const item of accountNav(features)) {
			commands.push({
				id: `nav:${item.href}`,
				group: 'Account',
				label: item.label,
				keywords: `settings ${item.keywords ?? ''}`,
				icon: item.icon,
				run: navigate(item.href)
			});
		}
		if (features.organizations) {
			for (const org of organizations.filter((o) => o.slug !== current?.slug)) {
				commands.push({
					id: `org:${org.slug}`,
					group: 'Switch organization',
					label: org.name,
					keywords: 'switch organization workspace',
					icon: Building2,
					run: navigate(resolve('/app/[org]', { org: org.slug }))
				});
			}
		}
		commands.push(
			{
				id: 'theme:light',
				group: 'Preferences',
				label: 'Use light theme',
				keywords: 'appearance',
				icon: Sun,
				run: () => theme.set('light')
			},
			{
				id: 'theme:dark',
				group: 'Preferences',
				label: 'Use dark theme',
				keywords: 'appearance',
				icon: Moon,
				run: () => theme.set('dark')
			},
			{
				id: 'theme:system',
				group: 'Preferences',
				label: 'Use system theme',
				keywords: 'appearance',
				icon: Monitor,
				run: () => theme.set('system')
			},
			{
				id: 'auth:logout',
				group: 'Preferences',
				label: 'Sign out',
				keywords: 'log out logout',
				icon: LogOut,
				run: () =>
					(
						document.getElementById('command-palette-logout') as HTMLFormElement | null
					)?.requestSubmit()
			}
		);
		return commands;
	});

	const remoteCommands = $derived.by((): Command[] => {
		if (!remote || !current) return [];
		const org = current.slug;
		return [
			...remote.projects.map((project) => ({
				id: `project:${project.id}`,
				group: 'Projects',
				label: project.name,
				hint: project.status === 'archived' ? 'Archived' : undefined,
				icon: FolderKanban,
				run: navigate(resolve('/app/[org]/projects/[id]', { org, id: project.id }))
			})),
			...remote.members.map((member) => ({
				id: `member:${member.userId}`,
				group: 'Members',
				label: member.name,
				hint: member.email,
				icon: User,
				run: navigate(resolve(`/app/[org]/members?q=${encodeURIComponent(member.email)}`, { org }))
			}))
		];
	});

	const results = $derived.by(() => {
		const q = query.trim().toLowerCase();
		const local = q
			? baseCommands.filter((command) =>
					`${command.label} ${command.group} ${command.keywords ?? ''}`.toLowerCase().includes(q)
				)
			: baseCommands;
		return [...remoteCommands, ...local];
	});

	// Keep the highlighted row inside the list as results change.
	const active = $derived(Math.min(activeIndex, Math.max(0, results.length - 1)));

	// Open/close the native dialog and reset state when it opens.
	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			query = '';
			activeIndex = 0;
			remote = null;
			dialog.showModal();
			input?.focus();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	// Live search against the database (projects and members of the current organization).
	$effect(() => {
		const q = query.trim();
		const slug = current?.slug;
		if (!open || !slug || q.length < 2) {
			remote = null;
			return;
		}
		const controller = new AbortController();
		const timer = setTimeout(async () => {
			searching = true;
			try {
				const response = await fetch(`/app/${slug}/search?q=${encodeURIComponent(q)}`, {
					signal: controller.signal,
					headers: { accept: 'application/json' }
				});
				if (response.ok) remote = (await response.json()) as SearchResponse;
			} catch {
				// Aborted or offline: keep showing local commands.
			} finally {
				searching = false;
			}
		}, 150);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});

	function execute(command: Command | undefined) {
		if (!command) return;
		open = false;
		command.run();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			activeIndex = (active + 1) % Math.max(1, results.length);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			activeIndex = (active - 1 + results.length) % Math.max(1, results.length);
		} else if (event.key === 'Enter') {
			event.preventDefault();
			execute(results[active]);
		}
	}

	function onWindowKeydown(event: KeyboardEvent) {
		if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
			event.preventDefault();
			open = !open;
		}
	}

	$effect(() => {
		document.getElementById(`${listboxId}-${active}`)?.scrollIntoView({ block: 'nearest' });
	});
</script>

<svelte:window onkeydown={onWindowKeydown} />

<form id="command-palette-logout" method="POST" action="/logout" hidden></form>

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	aria-label="Command palette"
	class="mx-auto mt-[12vh] w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-xl border border-border bg-surface-raised p-0 text-foreground shadow-2xl"
>
	<div class="flex items-center gap-3 border-b border-border px-4">
		{#if searching}
			<LoaderCircle class="size-4 animate-spin text-muted-foreground" aria-hidden="true" />
		{:else}
			<Search class="size-4 text-muted-foreground" aria-hidden="true" />
		{/if}
		<input
			bind:this={input}
			bind:value={query}
			oninput={() => (activeIndex = 0)}
			{onkeydown}
			type="text"
			role="combobox"
			aria-expanded="true"
			aria-controls={listboxId}
			aria-activedescendant={results.length ? `${listboxId}-${active}` : undefined}
			aria-autocomplete="list"
			aria-label="Search commands, projects and members"
			placeholder={current ? `Search ${current.name} or jump to…` : 'Jump to…'}
			autocomplete="off"
			spellcheck="false"
			class="h-12 w-full border-0 bg-transparent px-0 text-sm focus:ring-0 focus:outline-none"
		/>
		<kbd
			class="hidden rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:block"
		>
			Esc
		</kbd>
	</div>

	<ul id={listboxId} role="listbox" aria-label="Results" class="max-h-[50vh] overflow-y-auto p-2">
		{#each results as command, index (command.id)}
			{#if index === 0 || results[index - 1].group !== command.group}
				<li role="presentation" class="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">
					{command.group}
				</li>
			{/if}
			<li
				id="{listboxId}-{index}"
				role="option"
				tabindex="-1"
				aria-selected={index === active}
				onclick={() => execute(command)}
				onkeydown={(event) => event.key === 'Enter' && execute(command)}
				onmousemove={() => (activeIndex = index)}
				class={[
					'flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm',
					index === active && 'bg-accent'
				]}
			>
				<command.icon class="size-4 shrink-0 text-muted-foreground" />
				<span class="flex-1 truncate">{command.label}</span>
				{#if command.hint}<span class="truncate text-xs text-muted-foreground">{command.hint}</span
					>{/if}
				{#if index === active}
					<CornerDownLeft class="size-3.5 text-muted-foreground" aria-hidden="true" />
				{/if}
			</li>
		{:else}
			<li class="px-2 py-8 text-center text-sm text-muted-foreground" role="presentation">
				{query.trim().length >= 2 && searching ? 'Searching…' : 'No results.'}
			</li>
		{/each}
	</ul>

	<div
		class="flex items-center gap-4 border-t border-border px-4 py-2 text-xs text-muted-foreground"
	>
		<span><kbd class="font-mono">↑↓</kbd> navigate</span>
		<span><kbd class="font-mono">↵</kbd> open</span>
		<span class="ml-auto">Search looks at projects and members of this organization</span>
	</div>
</dialog>
