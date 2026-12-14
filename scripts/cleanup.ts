/**
 * Deletes expired sessions, tokens, invitations, old read notifications and rate-limit rows.
 * Usage: npm run maintenance:cleanup   (schedule daily in production)
 */
import { runCleanup } from '$lib/server/services/maintenance';
import { openDatabase, runScript } from './lib/context';

await runScript('Cleanup', async () => {
	const database = await openDatabase();
	try {
		const result = await runCleanup(database.db);
		console.log('✔ Cleanup finished', result);
	} finally {
		await database.close();
	}
});
