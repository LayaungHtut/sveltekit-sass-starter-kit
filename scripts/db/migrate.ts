/**
 * Applies pending SQL migrations from ./drizzle.
 * Usage: npm run db:migrate
 * Safe to run repeatedly and suitable as a production release step.
 */
import { countPendingMigrations } from '$lib/server/db';
import { openDatabase, runScript } from '../lib/context';

await runScript('Migration', async () => {
	const database = await openDatabase();
	try {
		const pending = await countPendingMigrations(database.db);
		if (pending === 0) {
			console.log('✔ Database is up to date — no migrations to apply.');
			return;
		}
		console.log(`Applying ${pending ?? 'all'} migration(s) with ${database.driver}…`);
		await database.migrate();
		console.log('✔ Migrations applied.');
	} finally {
		await database.close();
	}
});
