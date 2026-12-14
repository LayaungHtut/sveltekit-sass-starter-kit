/**
 * One-command local setup: creates .env, validates configuration, migrates and seeds.
 * Usage: npm run setup [-- --no-seed]
 */
import { copyFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { hasFlag, isLocalDatabaseUrl, loadScriptConfig, runScript } from './lib/context';

const MIN_NODE = [22, 12];

await runScript('Setup', async () => {
	const [major, minor] = process.versions.node.split('.').map(Number);
	if (major < MIN_NODE[0] || (major === MIN_NODE[0] && minor < MIN_NODE[1])) {
		throw new Error(
			`Node.js ${MIN_NODE.join('.')} or newer is required (found ${process.versions.node}).`
		);
	}

	if (!existsSync('.env')) {
		copyFileSync('.env.example', '.env');
		console.log('✔ Created .env from .env.example');
	} else {
		console.log('✔ .env already exists (left unchanged)');
	}

	const config = loadScriptConfig();
	console.log(
		`✔ Configuration is valid (environment: ${config.env}, database: ${config.database.driver})`
	);

	run('Applying migrations', ['scripts/db/migrate.ts']);
	if (hasFlag('no-seed')) {
		console.log('\n→ Skipping development data (--no-seed).');
	} else if (config.isProduction || !isLocalDatabaseUrl(config.database.url)) {
		console.log(
			'\n→ Skipping development data: demo accounts are only created in a local, non-production database.'
		);
	} else {
		run('Seeding development data', ['scripts/db/seed.ts', '--if-empty']);
	}

	console.log(`
Done! Next steps:

  npm run dev        start the app at http://localhost:5173
  npm run doctor     re-check configuration at any time

Emails are written to a local mailbox you can read at /dev/mailbox.
`);
});

function run(label: string, args: string[]) {
	console.log(`\n→ ${label}…`);
	const result = spawnSync(process.execPath, ['--import', 'tsx', ...args], { stdio: 'inherit' });
	if (result.status !== 0) throw new Error(`${label} failed.`);
}
