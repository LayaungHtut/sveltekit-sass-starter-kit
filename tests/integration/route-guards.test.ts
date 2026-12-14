import { randomUUID } from 'node:crypto';
import { isActionFailure, isHttpError, isRedirect, type RequestEvent } from '@sveltejs/kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SessionUser } from '$lib/server/auth/sessions';
import { createInvitation } from '$lib/server/services/invitations';
import type { OrgContext } from '$lib/server/services/organizations';
import { createProject } from '$lib/server/services/projects';
import { NO_REQUEST_META } from '$lib/server/services/types';
import {
	addMember,
	createOrgWithOwner,
	createUser,
	setupTestContext,
	type TestContext
} from './helpers';

/**
 * Route-level guard coverage.
 *
 * SvelteKit runs form actions and +server.ts handlers without running layout loads, so every
 * entry point must call a guard itself. The service-level tests (tenant-isolation.test.ts) cannot
 * catch a route that forgets to. This file discovers EVERY route module under src/routes/app and
 * src/routes/onboarding and calls each load, action and endpoint with:
 *   - no session                      → must redirect to /login
 *   - a user from another organization → must 404 (the organization "does not exist")
 *   - a plain member on admin routes  → must be refused (403)
 * with ids that belong to the target organization, so a missing guard would act on real data.
 *
 * A new route under /app/[org] is covered automatically; if it is intentionally different, add
 * it to the exceptions below with a reason.
 */
type Handler = (event: RequestEvent) => unknown;
interface RouteModule {
	load?: Handler;
	actions?: Record<string, Handler>;
	GET?: Handler;
	POST?: Handler;
	PATCH?: Handler;
	DELETE?: Handler;
}

const modules = {
	...import.meta.glob<RouteModule>('/src/routes/app/**/+{page,layout}.server.ts', { eager: true }),
	...import.meta.glob<RouteModule>('/src/routes/app/**/+server.ts', { eager: true }),
	...import.meta.glob<RouteModule>('/src/routes/onboarding/**/+{page,layout}.server.ts', {
		eager: true
	})
};

interface EntryPoint {
	name: string;
	file: string;
	orgScoped: boolean;
	method: string;
	call: Handler;
}

function entryPoints(): EntryPoint[] {
	const result: EntryPoint[] = [];
	for (const [file, mod] of Object.entries(modules)) {
		const route = file.replace('/src/routes', '').replace(/\/\+[a-z.]+$/, '') || '/';
		const orgScoped = file.includes('/[org]');
		if (mod.load)
			result.push({ name: `load ${route}`, file, orgScoped, method: 'GET', call: mod.load });
		for (const [action, fn] of Object.entries(mod.actions ?? {})) {
			result.push({
				name: `action ${route}?/${action}`,
				file,
				orgScoped,
				method: 'POST',
				call: fn
			});
		}
		for (const method of ['GET', 'POST', 'PATCH', 'DELETE'] as const) {
			const fn = mod[method];
			if (fn) result.push({ name: `${method} ${route}`, file, orgScoped, method, call: fn });
		}
	}
	return result;
}

let t: TestContext;
let owner: SessionUser;
let member: SessionUser;
let outsider: SessionUser;
let ctxA: OrgContext;
let ids: Record<string, string>;

const RUNTIME = Symbol.for('saasforge.runtime');

beforeAll(async () => {
	t = await setupTestContext();
	const s = t.services;
	owner = await createUser(s, { email: 'owner@a.example.com', name: 'Owner A' });
	member = await createUser(s, { email: 'member@a.example.com', name: 'Member A' });
	outsider = await createUser(s, { email: 'outsider@b.example.com', name: 'Outsider' });
	ctxA = await createOrgWithOwner(s, owner, 'Org A');
	await createOrgWithOwner(s, outsider, 'Org B');
	const memberMembershipId = await addMember(s, ctxA.organization.id, member, 'member');
	const project = await createProject(
		s,
		{ organizationId: ctxA.organization.id, actor: ctxA.actor },
		{ name: 'Guarded project', description: '' },
		NO_REQUEST_META
	);
	const invitation = await createInvitation(
		s,
		ctxA,
		{ email: 'invitee@a.example.com', role: 'member' },
		NO_REQUEST_META
	);
	ids = {
		project: project.id,
		membership: memberMembershipId,
		ownerMembership: ctxA.membership.id,
		invitation: invitation.invitation.id
	};
	// Route modules resolve services through the runtime container; point it at the test database.
	(globalThis as Record<symbol, unknown>)[RUNTIME] = {
		handle: { services: s },
		promise: Promise.resolve({ services: s })
	};
});

afterAll(async () => {
	delete (globalThis as Record<symbol, unknown>)[RUNTIME];
	await t.close();
});

function makeEvent(entry: EntryPoint, user: SessionUser | null): RequestEvent {
	const url = new URL(
		`http://localhost:5173${entry.orgScoped ? `/app/${ctxA.organization.slug}/x` : '/app/x'}`
	);
	// Plausible form fields so that a route that parses before guarding would act on real rows.
	const form = new FormData();
	form.set(
		'id',
		entry.name.endsWith('?/remove')
			? ids.ownerMembership
			: entry.name.includes('members')
				? ids.invitation
				: ids.project
	);
	form.set('membershipId', ids.membership);
	form.set('role', 'owner');
	form.set('name', 'Changed by an attacker');
	form.set('slug', 'hijacked-org');
	form.set('email', 'attacker@evil.example.com');
	form.set('confirmation', ctxA.organization.slug);
	form.set('planId', 'pro');
	const cookies = new Map<string, string>();
	return {
		params: { org: ctxA.organization.slug, id: ids.project },
		url,
		route: { id: entry.file },
		locals: {
			requestId: randomUUID(),
			user,
			session: user ? { id: 'test-session', userId: user.id, expiresAt: new Date() } : null
		},
		request: new Request(url, {
			method: entry.method,
			...(entry.method === 'GET' ? {} : { body: form })
		}),
		cookies: {
			get: (name: string) => cookies.get(name),
			getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
			set: (name: string, value: string) => void cookies.set(name, value),
			delete: (name: string) => void cookies.delete(name),
			serialize: () => ''
		},
		getClientAddress: () => '203.0.113.9',
		setHeaders: () => {},
		depends: () => {},
		untrack: <T>(fn: () => T) => fn(),
		parent: async () => ({}),
		fetch,
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
}

type Outcome =
	| { kind: 'redirect'; location: string }
	| { kind: 'error'; status: number }
	| { kind: 'failure'; status: number }
	| { kind: 'ok' };

async function run(entry: EntryPoint, user: SessionUser | null): Promise<Outcome> {
	try {
		const result = await entry.call(makeEvent(entry, user));
		if (isActionFailure(result)) return { kind: 'failure', status: result.status };
		return { kind: 'ok' };
	} catch (error) {
		if (isRedirect(error)) return { kind: 'redirect', location: error.location };
		if (isHttpError(error)) return { kind: 'error', status: error.status };
		throw error;
	}
}

/** Entry points reachable without a session on purpose. */
const PUBLIC = new Set<string>([
	// Redirects /app/settings → /app/settings/profile, which is guarded.
	'load /app/settings'
]);

/**
 * Admin-only entry points and the result a plain member must get. Any other org-scoped entry
 * point is allowed for members (members can read the organization and work on projects).
 */
const MEMBER_REFUSED = [
	'load /app/[org]/audit-log',
	'load /app/[org]/settings/api-keys',
	'action /app/[org]/settings/api-keys?/create',
	'action /app/[org]/settings/api-keys?/revoke',
	'action /app/[org]/settings?/update',
	'action /app/[org]/settings?/delete',
	'action /app/[org]/settings/billing?/checkout',
	'action /app/[org]/settings/billing?/portal',
	'action /app/[org]/members?/invite',
	'action /app/[org]/members?/resendInvitation',
	'action /app/[org]/members?/revokeInvitation',
	'action /app/[org]/members?/changeRole',
	'action /app/[org]/members?/remove',
	'action /app/[org]/projects/[id]?/delete',
	'GET /app/[org]/export'
];

describe('route guard coverage', () => {
	it('discovers the application routes', () => {
		const names = entryPoints().map((entry) => entry.name);
		expect(names.length).toBeGreaterThan(40);
		for (const expected of MEMBER_REFUSED) expect(names).toContain(expected);
	});

	it('sends signed-out visitors to the sign-in page from every /app and onboarding entry point', async () => {
		const unguarded: string[] = [];
		for (const entry of entryPoints()) {
			if (PUBLIC.has(entry.name)) continue;
			const outcome = await run(entry, null);
			if (!(outcome.kind === 'redirect' && outcome.location.startsWith('/login'))) {
				unguarded.push(`${entry.name} → ${JSON.stringify(outcome)}`);
			}
		}
		expect(unguarded).toEqual([]);
	});

	it('answers 404 to users of other organizations on every /app/[org] entry point', async () => {
		const leaks: string[] = [];
		for (const entry of entryPoints().filter((e) => e.orgScoped)) {
			const outcome = await run(entry, outsider);
			if (!(outcome.kind === 'error' && outcome.status === 404)) {
				leaks.push(`${entry.name} → ${JSON.stringify(outcome)}`);
			}
		}
		expect(leaks).toEqual([]);
	});

	it('refuses admin-only entry points to plain members', async () => {
		const allowed: string[] = [];
		const byName = new Map(entryPoints().map((entry) => [entry.name, entry]));
		for (const name of MEMBER_REFUSED) {
			const outcome = await run(byName.get(name)!, member);
			const refused =
				(outcome.kind === 'error' || outcome.kind === 'failure') && outcome.status === 403;
			if (!refused) allowed.push(`${name} → ${JSON.stringify(outcome)}`);
		}
		expect(allowed).toEqual([]);
	});

	it('left organization A untouched', async () => {
		const [project] = await t.services.db.query.projects.findMany({
			where: (p, { eq }) => eq(p.id, ids.project)
		});
		expect(project).toMatchObject({ name: 'Guarded project', status: 'active' });
		const org = await t.services.db.query.organizations.findFirst({
			where: (o, { eq }) => eq(o.id, ctxA.organization.id)
		});
		expect(org?.slug).toBe(ctxA.organization.slug);
	});
});
