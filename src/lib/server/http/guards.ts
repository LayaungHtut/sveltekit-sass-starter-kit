import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import type { FeatureFlag } from '$lib/config/features';
import { hasPermission, type Permission } from '$lib/authz/permissions';
import type { SessionUser } from '$lib/server/auth/sessions';
import { isAppError } from '$lib/server/errors';
import { useServices } from '$lib/server/runtime';
import { findMembershipBySlug, type OrgContext } from '$lib/server/services/organizations';
import { userActor, type RequestMeta } from '$lib/server/services/types';

/**
 * Route guards.
 *
 * IMPORTANT: SvelteKit runs form actions and `+server.ts` handlers *without* running layout
 * loads, and runs page and layout loads in parallel. A check in a layout therefore protects
 * nothing on its own. Every load, action and endpoint that touches protected data calls one
 * of these guards itself. They are cached per request, so repeated calls are cheap.
 */

export function requireUser(event: RequestEvent): SessionUser {
	if (!event.locals.user) {
		const target = event.url.pathname + event.url.search;
		redirect(303, `/login?redirectTo=${encodeURIComponent(target)}`);
	}
	return event.locals.user;
}

/**
 * Resolves the organization from the `[org]` URL segment and verifies the signed-in user is a
 * member. Non-members get a 404 (not 403) so organization slugs cannot be probed.
 */
export async function requireOrgContext(
	event: RequestEvent,
	permission?: Permission
): Promise<OrgContext> {
	const user = requireUser(event);
	const slug = event.params.org;
	if (!slug) throw new Error('requireOrgContext() can only be used under /app/[org]');

	const cache = (event.locals.orgContexts ??= new Map());
	let pending = cache.get(slug);
	if (!pending) {
		pending = findMembershipBySlug(useServices().db, user.id, slug).then((row) =>
			row
				? {
						organization: row.organization,
						membership: row.membership,
						user,
						actor: userActor(user)
					}
				: null
		);
		cache.set(slug, pending);
	}

	const context = await pending;
	if (!context) error(404, 'Organization not found');
	if (permission) requirePermission(context, permission);
	return context;
}

/** Throws 403 unless the member has `permission` (for checks after the context is loaded). */
export function requirePermission(ctx: OrgContext, permission: Permission): void {
	if (!hasPermission(ctx.membership.role, permission)) {
		error(403, 'You do not have permission to do that in this organization.');
	}
}

/** Disabled features behave as if the route does not exist. */
export function requireFeature(flag: FeatureFlag): void {
	if (!useServices().config.features[flag]) error(404, 'Not found');
}

export function requestMeta(event: RequestEvent): RequestMeta {
	let ip: string | null = null;
	try {
		ip = event.getClientAddress();
	} catch {
		// Not available in every environment (e.g. some adapters during prerendering).
	}
	const userAgent = event.request.headers.get('user-agent');
	return { ip, userAgent: userAgent ? userAgent.slice(0, 512) : null };
}

/** Converts service `AppError`s thrown during a load into SvelteKit HTTP errors. */
export async function loadOrError<T>(fn: () => Promise<T>): Promise<T> {
	try {
		return await fn();
	} catch (caught) {
		if (isAppError(caught)) error(caught.status, caught.message);
		throw caught;
	}
}
