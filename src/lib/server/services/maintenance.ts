import { lt } from 'drizzle-orm';
import { deleteExpiredSessions } from '$lib/server/auth/sessions';
import { deleteExpiredAuthTokens } from '$lib/server/auth/tokens';
import type { Database } from '$lib/server/db';
import { rateLimits } from '$lib/server/db/schema';
import { deleteExpiredInvitations } from './invitations';
import { deleteOldReadNotifications } from './notifications';

/**
 * Removes expired rows. Nothing depends on this for correctness (expired sessions, tokens and
 * invitations are rejected when used), it only keeps tables small. Schedule
 * `npm run maintenance:cleanup` daily (cron, a platform scheduler, or a GitHub Action).
 */
export async function runCleanup(db: Database) {
	const [sessionsDeleted, tokensDeleted, invitationsDeleted, notificationsDeleted, rateLimitRows] =
		await Promise.all([
			deleteExpiredSessions(db),
			deleteExpiredAuthTokens(db),
			deleteExpiredInvitations(db),
			deleteOldReadNotifications(db),
			db
				.delete(rateLimits)
				.where(lt(rateLimits.resetAt, new Date()))
				.returning({ key: rateLimits.key })
		]);
	return {
		sessionsDeleted,
		tokensDeleted,
		invitationsDeleted,
		notificationsDeleted,
		rateLimitRowsDeleted: rateLimitRows.length
	};
}
