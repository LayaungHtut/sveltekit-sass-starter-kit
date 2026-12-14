/**
 * Diagnoses a local or production environment and prints actionable fixes.
 * Usage: npm run doctor
 */
import { accessSync, constants, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import { brand } from '$lib/config/brand';
import { ConfigError, loadConfig, type AppConfig } from '$lib/server/config';
import { countPendingMigrations, createDatabase } from '$lib/server/db';
import { defaultEnv, loadDotEnv } from './lib/context';

let failures = 0;
const ok = (message: string) => console.log(`  ✔ ${message}`);
const warn = (message: string) => console.log(`  ⚠ ${message}`);
const fail = (message: string, fix?: string) => {
	failures += 1;
	console.log(`  ✖ ${message}${fix ? `\n      → ${fix}` : ''}`);
};

console.log(`\n${brand.fullName} · doctor\n`);

const [major, minor] = process.versions.node.split('.').map(Number);
if (major > 22 || (major === 22 && minor >= 12)) ok(`Node.js ${process.versions.node}`);
else fail(`Node.js ${process.versions.node} is too old`, 'Install Node.js 22.12 or newer.');

if (existsSync('.env')) ok('.env file found');
else
	warn(
		'.env not found — using process environment only (run `npm run setup` for local development)'
	);
loadDotEnv();

let config: AppConfig | null = null;
try {
	const loaded = loadConfig(process.env, { defaultEnv: defaultEnv() });
	config = loaded.config;
	ok(`Configuration valid (APP_ENV=${config.env})`);
	for (const warning of loaded.warnings) warn(warning);
} catch (error) {
	if (error instanceof ConfigError) {
		for (const issue of error.issues) fail(issue);
	} else throw error;
}

if (config) {
	try {
		const database = await createDatabase(config.database);
		try {
			await database.db.execute(sql`select 1`);
			ok(`Database reachable (${config.database.driver})`);
			const pending = await countPendingMigrations(database.db);
			if (pending === 0) ok('All migrations applied');
			else if (pending === null) warn('Migration journal not found (drizzle/meta/_journal.json)');
			else fail(`${pending} migration(s) pending`, 'Run `npm run db:migrate`.');
		} finally {
			await database.close();
		}
	} catch (error) {
		fail(
			`Database not reachable: ${(error as Error).message.split('\n')[0]}`,
			'Check DATABASE_URL (and `npm run db:up` for Docker).'
		);
	}

	const email = config.email.provider;
	if (email === 'mailbox' || email === 'log') {
		warn(
			`Emails are not delivered (EMAIL_PROVIDER=${email}). Fine for development; production needs resend or postmark.`
		);
	} else ok(`Email provider: ${email} (verify delivery with a real message before launch)`);

	if (config.billing.provider === 'none')
		warn('Billing provider: none — everyone is on the free plan, checkout is disabled.');
	else ok('Billing provider: stripe (run through BILLING.md test-mode checklist before launch)');

	if (config.storage.provider === 'local') {
		const dir = resolve(config.storage.localDir);
		try {
			mkdirSync(dir, { recursive: true });
			accessSync(dir, constants.W_OK);
			ok(`Upload directory writable (${config.storage.localDir})`);
		} catch {
			fail(`Upload directory not writable: ${dir}`, 'Fix permissions or set STORAGE_LOCAL_DIR.');
		}
	}

	if (config.isProduction && config.rateLimit.store === 'memory') {
		warn(
			'Rate limits are per process (RATE_LIMIT_STORE=memory). Use postgres when running several instances.'
		);
	}
}

console.log(failures === 0 ? '\nAll checks passed.\n' : `\n${failures} problem(s) found.\n`);
process.exitCode = failures === 0 ? 0 : 1;
