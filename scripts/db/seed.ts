/**
 * DEVELOPMENT SEED DATA — fictional people and organizations for local development and demos.
 * Usage: npm run db:seed   (refuses to run in production, on a non-local database without
 *        --allow-remote, or on a database that already has users)
 *
 * Records are created through the real service functions, so audit entries and notifications
 * are produced exactly as they would be by the app.
 */
import { and, count, eq } from 'drizzle-orm';
import type { Role } from '$lib/authz/roles';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, type DemoAccountKey } from '$lib/config/demo';
import { hashPassword } from '$lib/server/auth/password';
import { toSessionUser, type SessionUser } from '$lib/server/auth/sessions';
import { memberships, users } from '$lib/server/db/schema';
import { createLogger } from '$lib/server/logger';
import { createMemoryStore, createRateLimiter } from '$lib/server/rate-limit';
import { createApiKey } from '$lib/server/services/api-keys';
import { recordAudit } from '$lib/server/services/audit';
import { setPlanManually } from '$lib/server/services/billing';
import { createServices, type AppServices } from '$lib/server/services/container';
import { createInvitation } from '$lib/server/services/invitations';
import {
	changeMemberRole,
	createOrganization,
	type Organization,
	type OrgContext
} from '$lib/server/services/organizations';
import { createProject, setProjectArchived } from '$lib/server/services/projects';
import { NO_REQUEST_META, userActor } from '$lib/server/services/types';
import {
	assertLocalDatabase,
	hasFlag,
	loadScriptConfig,
	runScript,
	ScriptRefusal
} from '../lib/context';

const ACME_PROJECTS: [name: string, description: string][] = [
	['Customer portal redesign', 'New self-service portal with account management and invoices.'],
	['Billing migration', 'Move legacy invoicing to the new subscription model.'],
	['Mobile app v2', 'Offline mode, push notifications and a refreshed navigation.'],
	['Data warehouse', 'Nightly ELT into the analytics warehouse.'],
	['Onboarding emails', 'Lifecycle email sequence for new workspaces.'],
	['Public API v1', 'Stable REST API with API keys and rate limits.'],
	['SSO for enterprise', 'SAML single sign-on for enterprise customers.'],
	['Status page', 'Public status page fed by uptime checks.'],
	['Search improvements', 'Typo tolerance and ranking for in-app search.'],
	['Accessibility audit', 'WCAG 2.2 AA review of core flows.'],
	['Localization', 'French and German translations for the web app.'],
	['Usage-based pricing', 'Metering pipeline for usage-based plans.'],
	['Help center', 'Searchable help articles linked from the app.'],
	['Audit log exports', 'Scheduled CSV exports of the audit log.'],
	['Performance budget', 'Bundle-size and Core Web Vitals budgets in CI.'],
	['Design system', 'Shared component library and tokens.'],
	['Referral program', 'Invite rewards for existing customers.'],
	['Slack integration', 'Notify channels about project updates.'],
	['Webhooks', 'Outgoing webhooks with retries and signing.'],
	['Data retention policy', 'Configurable retention for logs and exports.'],
	['Security questionnaire', 'Answers to common customer security reviews.'],
	['Q3 roadmap', 'Planning document for next quarter.']
];

const meta = NO_REQUEST_META;

await runScript('Seed', async () => {
	const config = loadScriptConfig();
	if (config.isProduction) {
		throw new ScriptRefusal(
			'Refusing to seed a production environment. Seed data is for development only.'
		);
	}
	// The demo accounts share a published password. A fresh production database is empty, so
	// "only seed empty databases" is not enough protection when .env points at a remote server.
	assertLocalDatabase('create demo accounts with a publicly known password there');

	const handle = await createServices(config, {
		// Seeding creates many records at once; rate limits would only get in the way here.
		rateLimiter: createRateLimiter(createMemoryStore(), { disabled: true }),
		// Keep the output readable: the seed's own summary below is what matters.
		logger: createLogger({ level: 'warn', format: 'pretty' })
	});
	const s = handle.services;
	try {
		const [{ total }] = await s.db.select({ total: count() }).from(users);
		if (total > 0) {
			if (hasFlag('if-empty')) {
				console.log('Database already has users — skipping seed.');
				return;
			}
			throw new ScriptRefusal(
				'The database already contains users. Run `npm run db:reset` to start from a clean database.'
			);
		}

		console.log('Seeding DEVELOPMENT data (fictional people and organizations)…');
		const people = await createPeople(s);

		// Acme Labs: Pro plan (granted manually), three members, enough projects to paginate.
		const acme = await createOrganization(
			s,
			people.avery,
			{ name: 'Acme Labs', slug: 'acme' },
			meta
		);
		const acmeOwner = await contextFor(s, acme, people.avery);
		const jordanMembership = await addMember(s, acme.id, people.jordan, 'member');
		await addMember(s, acme.id, people.sam, 'member');
		await changeMemberRole(s, acmeOwner, { membershipId: jordanMembership, role: 'admin' }, meta);
		await setPlanManually(s.db, acme.id, 'pro');

		const authors = [people.avery, people.jordan, people.sam];
		const created = [];
		for (const [index, [name, description]] of ACME_PROJECTS.entries()) {
			const actor = userActor(authors[index % authors.length]);
			created.push(
				await createProject(s, { organizationId: acme.id, actor }, { name, description }, meta)
			);
		}
		// Archived by a teammate, so the creators receive a notification.
		for (const project of created.slice(-3)) {
			await setProjectArchived(
				s,
				{ organizationId: acme.id, actor: userActor(people.jordan) },
				project.id,
				true,
				meta
			);
		}
		await createInvitation(s, acmeOwner, { email: 'riley@example.com', role: 'member' }, meta);
		const { secret } = await createApiKey(
			s,
			acmeOwner,
			{
				name: 'Local development',
				scopes: ['projects:read', 'projects:write'],
				expiresInDays: null
			},
			meta
		);

		// Riverbend Studio: Free plan, owned by Morgan; Avery is a member.
		const riverbend = await createOrganization(
			s,
			people.morgan,
			{ name: 'Riverbend Studio', slug: 'riverbend' },
			meta
		);
		await addMember(s, riverbend.id, people.avery, 'member');
		for (const [name, description] of [
			['Brand refresh', 'New logo, typography and color palette.'],
			['Website launch', 'Marketing site with case studies.']
		]) {
			await createProject(
				s,
				{ organizationId: riverbend.id, actor: userActor(people.morgan) },
				{ name, description },
				meta
			);
		}

		console.log('\n✔ Development data created.\n');
		console.log(`  Sign in with any of these accounts (password: ${DEMO_PASSWORD}):`);
		for (const account of DEMO_ACCOUNTS)
			console.log(`   • ${account.email.padEnd(20)} ${account.summary}`);
		console.log('\n  Organizations: /app/acme (Pro plan), /app/riverbend (Free plan)');
		console.log(`  API key for Acme Labs (shown once — save it to try the API):\n   ${secret}\n`);
	} finally {
		await handle.close();
	}
});

async function createPeople(s: AppServices): Promise<Record<DemoAccountKey, SessionUser>> {
	const passwordHash = await hashPassword(DEMO_PASSWORD);
	const now = new Date();
	const entries = await Promise.all(
		DEMO_ACCOUNTS.map(async (account) => {
			const [user] = await s.db
				.insert(users)
				.values({
					name: account.name,
					email: account.email,
					passwordHash,
					emailVerifiedAt: now,
					onboardingCompletedAt: now
				})
				.returning();
			return [account.key, toSessionUser(user)] as const;
		})
	);
	return Object.fromEntries(entries) as Record<DemoAccountKey, SessionUser>;
}

async function contextFor(
	s: AppServices,
	organization: Organization,
	user: SessionUser
): Promise<OrgContext> {
	const [membership] = await s.db
		.select()
		.from(memberships)
		.where(and(eq(memberships.organizationId, organization.id), eq(memberships.userId, user.id)));
	return {
		organization,
		membership: { id: membership.id, role: membership.role, userId: user.id, lastAccessedAt: null },
		user,
		actor: userActor(user)
	};
}

async function addMember(
	s: AppServices,
	organizationId: string,
	user: SessionUser,
	role: Exclude<Role, 'owner'>
) {
	const [row] = await s.db
		.insert(memberships)
		.values({ organizationId, userId: user.id, role })
		.returning();
	await recordAudit(s.db, {
		organizationId,
		actor: userActor(user),
		action: 'member.joined',
		resource: { type: 'user', id: user.id },
		metadata: { member: user.name, role, source: 'seed' },
		meta
	});
	return row.id;
}
