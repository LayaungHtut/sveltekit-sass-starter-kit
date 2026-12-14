/**
 * Drops every table, re-applies migrations and (unless --no-seed) re-seeds development data.
 * Usage: npm run db:reset [-- --yes] [-- --no-seed]
 * Refuses to run in production.
 */
import { createInterface } from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { sql } from 'drizzle-orm';
import {
	assertLocalDatabase,
	defaultEnv,
	hasFlag,
	loadDotEnv,
	ScriptRefusal,
	openDatabase,
	runScript
} from '../lib/context';

await runScript('Reset', async () => {
	loadDotEnv();
	const appEnv = process.env.APP_ENV ?? defaultEnv();
	if (appEnv === 'production') {
		throw new ScriptRefusal('Refusing to reset a production database.');
	}

	// Resetting is meant for local databases. Remote hosts need an explicit --allow-remote.
	assertLocalDatabase('delete all of its data');

	if (!hasFlag('yes')) {
		if (!process.stdin.isTTY) {
			throw new ScriptRefusal(
				'This deletes all data. Re-run with --yes to confirm (npm run db:reset -- --yes).'
			);
		}
		const rl = createInterface({ input: process.stdin, output: process.stdout });
		const answer = await rl.question(
			`This deletes ALL data in ${process.env.DATABASE_URL}. Type "reset" to continue: `
		);
		rl.close();
		if (answer.trim() !== 'reset') {
			console.log('Aborted.');
			return;
		}
	}

	const database = await openDatabase();
	try {
		await database.db.execute(sql`drop schema if exists drizzle cascade`);
		await database.db.execute(sql`drop schema if exists public cascade`);
		await database.db.execute(sql`create schema public`);
		console.log('✔ Dropped all tables.');
		await database.migrate();
		console.log('✔ Migrations applied.');
	} finally {
		await database.close();
	}

	if (!hasFlag('no-seed')) {
		// Run the seed in its own process so it opens the database with the same code path as usual.
		const seedArgs = ['--import', 'tsx', 'scripts/db/seed.ts'];
		if (hasFlag('allow-remote')) seedArgs.push('--allow-remote');
		const result = spawnSync(process.execPath, seedArgs, {
			stdio: 'inherit'
		});
		if (result.status !== 0) process.exitCode = result.status ?? 1;
	}
});
