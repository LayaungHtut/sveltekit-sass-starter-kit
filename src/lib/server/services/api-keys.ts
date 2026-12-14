import { and, count, desc, eq, gt, isNull, or } from 'drizzle-orm';
import type { ApiScope } from '$lib/authz/api-scopes';
import { randomToken, sha256Hex } from '$lib/server/crypto';
import type { Database } from '$lib/server/db';
import { apiKeys, organizations, users } from '$lib/server/db/schema';
import { NotFoundError } from '$lib/server/errors';
import { recordAudit } from './audit';
import { assertWithinLimit } from './billing';
import type { AppServices } from './container';
import { notifyUsers } from './notifications';
import { listOrganizationAdmins, lockOrganization, type OrgContext } from './organizations';
import type { RequestMeta } from './types';

/**
 * API keys — security model (see docs/api-keys.md):
 *  - Keys are 256-bit random secrets with a recognizable prefix (`sfk_`), so secret scanners
 *    and humans can identify them.
 *  - Only the SHA-256 hash is stored. The plaintext is returned once, at creation.
 *    (A fast hash is appropriate here because the secret has full entropy — unlike passwords.)
 *  - Keys belong to an organization, carry explicit scopes, may expire, and can be revoked.
 */
export const API_KEY_PREFIX = 'sfk_';
const KEY_PATTERN = /^sfk_[A-Za-z0-9_-]{43}$/;
/** Characters of the key shown in the UI to help people tell keys apart. */
const DISPLAY_PREFIX_LENGTH = API_KEY_PREFIX.length + 8;
/** `last_used_at` is written at most this often per key. */
const LAST_USED_RESOLUTION_MS = 60_000;

export type ApiKey = typeof apiKeys.$inferSelect;
export type ApiKeySummary = Omit<ApiKey, 'keyHash'> & { createdByName: string | null };

function activeKeyCondition(organizationId: string) {
	return and(
		eq(apiKeys.organizationId, organizationId),
		isNull(apiKeys.revokedAt),
		or(isNull(apiKeys.expiresAt), gt(apiKeys.expiresAt, new Date()))
	);
}

export async function listApiKeys(db: Database, organizationId: string): Promise<ApiKeySummary[]> {
	return db
		.select({
			id: apiKeys.id,
			organizationId: apiKeys.organizationId,
			createdByUserId: apiKeys.createdByUserId,
			createdByName: users.name,
			name: apiKeys.name,
			keyPrefix: apiKeys.keyPrefix,
			scopes: apiKeys.scopes,
			expiresAt: apiKeys.expiresAt,
			lastUsedAt: apiKeys.lastUsedAt,
			revokedAt: apiKeys.revokedAt,
			createdAt: apiKeys.createdAt
		})
		.from(apiKeys)
		.leftJoin(users, eq(users.id, apiKeys.createdByUserId))
		.where(eq(apiKeys.organizationId, organizationId))
		.orderBy(desc(apiKeys.createdAt));
}

export async function createApiKey(
	s: AppServices,
	ctx: OrgContext,
	input: { name: string; scopes: ApiScope[]; expiresInDays: number | null },
	meta: RequestMeta
): Promise<{ apiKey: ApiKey; secret: string }> {
	const secret = `${API_KEY_PREFIX}${randomToken(32)}`;
	const apiKey = await s.db.transaction(async (tx) => {
		await lockOrganization(tx, ctx.organization.id);
		const [{ active }] = await tx
			.select({ active: count() })
			.from(apiKeys)
			.where(activeKeyCondition(ctx.organization.id));
		await assertWithinLimit(s, tx, ctx.organization.id, 'apiKeys', active);

		const [row] = await tx
			.insert(apiKeys)
			.values({
				organizationId: ctx.organization.id,
				createdByUserId: ctx.user.id,
				name: input.name,
				keyPrefix: secret.slice(0, DISPLAY_PREFIX_LENGTH),
				keyHash: sha256Hex(secret),
				scopes: [...new Set(input.scopes)],
				expiresAt: input.expiresInDays
					? new Date(Date.now() + input.expiresInDays * 86_400_000)
					: null
			})
			.returning();
		await recordAudit(tx, {
			organizationId: ctx.organization.id,
			actor: ctx.actor,
			action: 'api_key.created',
			resource: { type: 'api_key', id: row.id },
			metadata: {
				name: row.name,
				keyPrefix: row.keyPrefix,
				scopes: row.scopes,
				expiresAt: row.expiresAt
			},
			meta
		});
		return row;
	});

	// New credentials are security-relevant: tell the other admins.
	const admins = await listOrganizationAdmins(s.db, ctx.organization.id);
	await notifyUsers(
		s,
		admins.filter((id) => id !== ctx.user.id),
		{
			organizationId: ctx.organization.id,
			category: 'security',
			type: 'api_key.created',
			title: `New API key in ${ctx.organization.name}`,
			body: `${ctx.user.name} created the API key “${apiKey.name}” (${apiKey.keyPrefix}…).`,
			link: `/app/${ctx.organization.slug}/settings/api-keys`
		}
	);
	return { apiKey, secret };
}

export async function revokeApiKey(
	s: AppServices,
	ctx: OrgContext,
	apiKeyId: string,
	meta: RequestMeta
): Promise<void> {
	const [revoked] = await s.db
		.update(apiKeys)
		.set({ revokedAt: new Date() })
		.where(
			and(
				eq(apiKeys.id, apiKeyId),
				eq(apiKeys.organizationId, ctx.organization.id),
				isNull(apiKeys.revokedAt)
			)
		)
		.returning();
	if (!revoked) throw new NotFoundError('API key not found or already revoked.');
	await recordAudit(s.db, {
		organizationId: ctx.organization.id,
		actor: ctx.actor,
		action: 'api_key.revoked',
		resource: { type: 'api_key', id: revoked.id },
		metadata: { name: revoked.name, keyPrefix: revoked.keyPrefix },
		meta
	});
}

export interface AuthenticatedApiKey {
	id: string;
	name: string;
	keyPrefix: string;
	scopes: ApiScope[];
	organization: { id: string; name: string; slug: string };
}

/** Resolves a presented key. Returns null for unknown, revoked or expired keys. */
export async function authenticateApiKey(
	db: Database,
	presented: string
): Promise<AuthenticatedApiKey | null> {
	if (!KEY_PATTERN.test(presented)) return null;
	const [row] = await db
		.select({
			key: apiKeys,
			organization: { id: organizations.id, name: organizations.name, slug: organizations.slug }
		})
		.from(apiKeys)
		.innerJoin(organizations, eq(organizations.id, apiKeys.organizationId))
		.where(eq(apiKeys.keyHash, sha256Hex(presented)))
		.limit(1);
	if (!row) return null;
	const { key } = row;
	if (key.revokedAt || (key.expiresAt && key.expiresAt.getTime() <= Date.now())) return null;

	if (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() > LAST_USED_RESOLUTION_MS) {
		await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, key.id));
	}
	return {
		id: key.id,
		name: key.name,
		keyPrefix: key.keyPrefix,
		scopes: key.scopes,
		organization: row.organization
	};
}
