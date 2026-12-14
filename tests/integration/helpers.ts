import { randomUUID } from 'node:crypto';
import type { RequestEvent } from '@sveltejs/kit';
import postgres from 'postgres';
import { hashPassword } from '$lib/server/auth/password';
import { toSessionUser, type SessionUser } from '$lib/server/auth/sessions';
import type { BillingProvider } from '$lib/server/billing';
import { loadConfig, type AppConfig } from '$lib/server/config';
import { createDatabase, type DatabaseHandle } from '$lib/server/db';
import { memberships, users } from '$lib/server/db/schema';
import { createEmailService, type OutgoingEmail } from '$lib/server/email';
import { createLogger } from '$lib/server/logger';
import { createMemoryStore, createRateLimiter, type RateLimiter } from '$lib/server/rate-limit';
import { createServices, type AppServices } from '$lib/server/services/container';
import {
	createOrganization,
	findMembershipBySlug,
	type OrgContext
} from '$lib/server/services/organizations';
import { NO_REQUEST_META, userActor } from '$lib/server/services/types';

/**
 * Integration test harness.
 *
 * Every test file gets its own, freshly migrated PostgreSQL database:
 *  - by default an in-memory PGlite instance (no setup needed),
 *  - or, when TEST_DATABASE_URL points at a PostgreSQL server, a throwaway database created on
 *    that server (CI runs the suite both ways).
 *
 * Only the email transport is replaced — by a capture transport that records messages instead of
 * sending them. Everything else (queries, constraints, transactions, rate limiting) is real.
 */
export interface TestContext {
	services: AppServices;
	config: AppConfig;
	/** Every email "sent" during the test file, oldest first. */
	emails: OutgoingEmail[];
	close(): Promise<void>;
}

export interface TestOptions {
	env?: Record<string, string>;
	billing?: BillingProvider;
	rateLimiter?: RateLimiter;
}

export async function setupTestContext(options: TestOptions = {}): Promise<TestContext> {
	const { config } = loadConfig(
		{
			DATABASE_URL: 'pglite:memory',
			APP_URL: 'http://localhost:5173',
			EMAIL_PROVIDER: 'log',
			STORAGE_PROVIDER: 'none',
			...options.env
		},
		{ defaultEnv: 'test' }
	);

	const { database, dropDatabase } = await createTestDatabase();
	await database.migrate();

	const emails: OutgoingEmail[] = [];
	const logger = createLogger({ level: 'error', format: 'json', write: () => {} });
	const email = createEmailService(
		{
			name: 'capture',
			delivers: false,
			async send(message) {
				emails.push(message);
				return { id: randomUUID() };
			}
		},
		config.email.from,
		logger
	);

	const handle = await createServices(config, {
		database,
		logger,
		email,
		billing: options.billing,
		rateLimiter: options.rateLimiter ?? createRateLimiter(createMemoryStore()),
		storage: null
	});

	return {
		services: handle.services,
		config,
		emails,
		async close() {
			await handle.close();
			await dropDatabase();
		}
	};
}

async function createTestDatabase(): Promise<{
	database: DatabaseHandle;
	dropDatabase: () => Promise<void>;
}> {
	const serverUrl = process.env.TEST_DATABASE_URL;
	if (!serverUrl) {
		const database = await createDatabase({
			url: 'pglite:memory',
			driver: 'pglite',
			pglitePath: null,
			poolMax: 1
		});
		return { database, dropDatabase: async () => {} };
	}

	const name = `saasforge_test_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
	const admin = postgres(serverUrl, { max: 1, onnotice: () => {} });
	await admin.unsafe(`create database ${name}`);
	const url = new URL(serverUrl);
	url.pathname = `/${name}`;
	const database = await createDatabase({
		url: url.toString(),
		driver: 'postgres',
		pglitePath: null,
		poolMax: 5
	});
	return {
		database,
		async dropDatabase() {
			await admin.unsafe(`drop database if exists ${name} with (force)`);
			await admin.end();
		}
	};
}

// --- Factories ---------------------------------------------------------------------------------

let passwordHash: Promise<string> | undefined;
export const TEST_PASSWORD = 'integration-test-password';

export async function createUser(
	s: AppServices,
	input: { email?: string; name?: string; verified?: boolean } = {}
): Promise<SessionUser> {
	passwordHash ??= hashPassword(TEST_PASSWORD);
	const [user] = await s.db
		.insert(users)
		.values({
			email: input.email ?? `user-${randomUUID().slice(0, 8)}@example.com`,
			name: input.name ?? 'Test User',
			passwordHash: await passwordHash,
			emailVerifiedAt: input.verified === false ? null : new Date()
		})
		.returning();
	return toSessionUser(user);
}

export async function createOrgWithOwner(
	s: AppServices,
	owner: SessionUser,
	name = 'Test Org'
): Promise<OrgContext> {
	const organization = await createOrganization(s, owner, { name }, NO_REQUEST_META);
	return orgContext(s, organization.slug, owner);
}

export async function addMember(
	s: AppServices,
	organizationId: string,
	user: SessionUser,
	role: 'owner' | 'admin' | 'member'
): Promise<string> {
	const [row] = await s.db
		.insert(memberships)
		.values({ organizationId, userId: user.id, role })
		.returning();
	return row.id;
}

/** Builds the same context `requireOrgContext()` would, failing if the user is not a member. */
export async function orgContext(
	s: AppServices,
	slug: string,
	user: SessionUser
): Promise<OrgContext> {
	const row = await findMembershipBySlug(s.db, user.id, slug);
	if (!row) throw new Error(`${user.email} is not a member of ${slug}`);
	return {
		organization: row.organization,
		membership: row.membership,
		user,
		actor: userActor(user)
	};
}

/** Extracts the token from the last emailed link matching `/path/<token>`. */
export function tokenFromEmail(emails: OutgoingEmail[], pathPrefix: string): string {
	for (const email of [...emails].reverse()) {
		const match = new RegExp(`${pathPrefix}/([A-Za-z0-9_-]{43})`).exec(email.text);
		if (match) return match[1];
	}
	throw new Error(`No email containing ${pathPrefix}/<token>`);
}

// --- API requests ----------------------------------------------------------------------------

export interface ApiCall {
	method?: string;
	path: string;
	key?: string;
	body?: unknown;
	params?: Record<string, string>;
	headers?: Record<string, string>;
}

/** A minimal RequestEvent, enough for the `apiRoute()` handlers. */
export function apiEvent({
	method = 'GET',
	path,
	key,
	body,
	params = {},
	headers = {}
}: ApiCall): RequestEvent {
	const url = new URL(path, 'http://localhost:5173');
	const request = new Request(url, {
		method,
		headers: {
			...(key ? { authorization: `Bearer ${key}` } : {}),
			...(body !== undefined ? { 'content-type': 'application/json' } : {}),
			...headers
		},
		body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
	});
	return {
		request,
		url,
		params,
		locals: { requestId: randomUUID(), user: null, session: null },
		getClientAddress: () => '203.0.113.7'
	} as unknown as RequestEvent;
}

export async function callApi(
	handler: (event: RequestEvent) => Response | Promise<Response>,
	call: ApiCall
): Promise<{ status: number; body: Record<string, unknown> | null; headers: Headers }> {
	const response = await handler(apiEvent(call));
	const text = await response.text();
	return {
		status: response.status,
		body: text ? JSON.parse(text) : null,
		headers: response.headers
	};
}
