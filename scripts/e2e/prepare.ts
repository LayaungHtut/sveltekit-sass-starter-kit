/**
 * Prepares a clean database for the Playwright suite: deletes .data/e2e, migrates and seeds.
 * Run by the Playwright webServer command (see playwright.config.ts) — not meant for manual use.
 */
import { rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { runScript } from '../lib/context';

export const E2E_DATA_DIR = '.data/e2e';

await runScript('E2E prepare', async () => {
	const url = process.env.DATABASE_URL ?? '';
	// Safety net: this script deletes data, so only ever touch the dedicated e2e directory.
	if (!url.startsWith(`pglite:./${E2E_DATA_DIR}/`)) {
		throw new Error(
			`Refusing to reset "${url}". E2E runs must use DATABASE_URL=pglite:./${E2E_DATA_DIR}/db.`
		);
	}
	rmSync(resolve(E2E_DATA_DIR), { recursive: true, force: true });
	rmSync(resolve(`${E2E_DATA_DIR}/db.lock`), { force: true });

	for (const script of ['scripts/db/migrate.ts', 'scripts/db/seed.ts']) {
		const result = spawnSync(process.execPath, ['--import', 'tsx', script], { stdio: 'inherit' });
		if (result.status !== 0) throw new Error(`${script} failed`);
	}
});
