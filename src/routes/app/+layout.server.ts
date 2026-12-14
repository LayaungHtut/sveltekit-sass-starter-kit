import { dev } from '$app/environment';
import { devMailboxEnabled } from '$lib/server/email/dev-mailbox';
import { requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { listInvitationsForEmail } from '$lib/server/services/invitations';
import { countUnread } from '$lib/server/services/notifications';
import { defaultOrganizationSlug, listUserOrganizations } from '$lib/server/services/organizations';
import { mediaUrl } from '$lib/utils/media';
import type { LayoutServerLoad } from './$types';

/**
 * Data for the application shell (sidebar, switcher, header). This load does NOT protect the
 * pages below it on its own — every page and action calls its own guard (see guards.ts).
 */
export const load: LayoutServerLoad = async (event) => {
	event.depends('app:shell');
	const user = requireUser(event);
	const s = useServices();

	const [organizations, unreadCount, invitations] = await Promise.all([
		listUserOrganizations(s.db, user.id),
		s.config.features.notifications ? countUnread(s.db, user.id) : Promise.resolve(0),
		user.emailVerified ? listInvitationsForEmail(s.db, user.email) : Promise.resolve([])
	]);

	const requested = event.params.org;
	const currentSlug =
		requested && organizations.some((org) => org.slug === requested)
			? requested
			: ((await defaultOrganizationSlug(s.db, user.id)) ?? null);

	return {
		user: {
			id: user.id,
			name: user.name,
			email: user.email,
			emailVerified: user.emailVerified,
			avatarUrl: mediaUrl(user.avatarKey)
		},
		organizations,
		currentOrganization: organizations.find((org) => org.slug === currentSlug) ?? null,
		unreadCount,
		pendingInvitations: invitations.length,
		features: s.config.features,
		devMailbox: devMailboxEnabled({ viteDev: dev, config: s.config, transport: s.email.transport })
	};
};
