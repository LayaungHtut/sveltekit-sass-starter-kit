import type { Component } from 'svelte';
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { hasPermission } from '$lib/authz/permissions';
import type { Role } from '$lib/authz/roles';
import type { FeatureFlags } from '$lib/config/features';
import {
	Bell,
	CreditCard,
	FolderKanban,
	KeyRound,
	LayoutDashboard,
	Mail,
	ScrollText,
	Settings,
	ShieldCheck,
	User,
	Users
} from '$lib/components/icons';

/**
 * Navigation shared by the sidebar, the mobile drawer and the command palette. Items are
 * filtered by role permissions and feature flags, so hidden UI and server checks agree.
 */
export interface NavItem {
	label: string;
	href: ResolvedPathname;
	icon: Component<{ class?: string }>;
	/** Extra words the command palette matches on. */
	keywords?: string;
	/** Exact match only (used for the dashboard, whose path prefixes every other page). */
	exact?: boolean;
}

export interface OrganizationSummary {
	slug: string;
	name: string;
	role: Role;
}

export function organizationNav(org: OrganizationSummary, features: FeatureFlags): NavItem[] {
	const params = { org: org.slug };
	const items: (NavItem | false)[] = [
		{
			label: 'Dashboard',
			href: resolve('/app/[org]', params),
			icon: LayoutDashboard,
			exact: true,
			keywords: 'home overview'
		},
		{ label: 'Projects', href: resolve('/app/[org]/projects', params), icon: FolderKanban },
		features.organizations && {
			label: 'Members',
			href: resolve('/app/[org]/members', params),
			icon: Users,
			keywords: 'team invite people roles'
		},
		hasPermission(org.role, 'audit:read') && {
			label: 'Audit log',
			href: resolve('/app/[org]/audit-log', params),
			icon: ScrollText,
			keywords: 'activity history security'
		},
		{
			label: 'Settings',
			href: resolve('/app/[org]/settings', params),
			icon: Settings,
			keywords: 'organization general'
		}
	];
	return items.filter((item): item is NavItem => Boolean(item));
}

export function organizationSettingsNav(
	org: OrganizationSummary,
	features: FeatureFlags
): NavItem[] {
	const params = { org: org.slug };
	const items: (NavItem | false)[] = [
		{ label: 'General', href: resolve('/app/[org]/settings', params), icon: Settings, exact: true },
		features.apiKeys &&
			hasPermission(org.role, 'api-key:manage') && {
				label: 'API keys',
				href: resolve('/app/[org]/settings/api-keys', params),
				icon: KeyRound,
				keywords: 'tokens integration'
			},
		features.billing && {
			label: 'Billing',
			href: resolve('/app/[org]/settings/billing', params),
			icon: CreditCard,
			keywords: 'plan subscription upgrade invoice'
		}
	];
	return items.filter((item): item is NavItem => Boolean(item));
}

export function accountNav(features: FeatureFlags): NavItem[] {
	const items: (NavItem | false)[] = [
		{
			label: 'Profile',
			href: resolve('/app/settings/profile'),
			icon: User,
			keywords: 'name avatar'
		},
		{
			label: 'Account',
			href: resolve('/app/settings/account'),
			icon: Mail,
			keywords: 'email export delete'
		},
		{
			label: 'Security',
			href: resolve('/app/settings/security'),
			icon: ShieldCheck,
			keywords: 'password sessions devices'
		},
		features.notifications && {
			label: 'Notifications',
			href: resolve('/app/settings/notifications'),
			icon: Bell,
			keywords: 'email preferences'
		}
	];
	return items.filter((item): item is NavItem => Boolean(item));
}

export function isActive(item: NavItem, pathname: string): boolean {
	return item.exact
		? pathname === item.href
		: pathname === item.href || pathname.startsWith(`${item.href}/`);
}
