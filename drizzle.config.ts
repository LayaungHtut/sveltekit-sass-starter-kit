import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// drizzle-kit does not load .env on its own.
if (existsSync('.env')) process.loadEnvFile('.env');

const url = process.env.DATABASE_URL ?? 'pglite:./.data/db';
const pglitePath = url.startsWith('pglite:') ? url.slice('pglite:'.length) : null;

if (pglitePath === 'memory') {
	throw new Error('drizzle-kit cannot connect to an in-memory PGlite database.');
}

export default defineConfig({
	schema: './src/lib/server/db/schema/index.ts',
	out: './drizzle',
	dialect: 'postgresql',
	strict: true,
	verbose: true,
	...(pglitePath
		? { driver: 'pglite' as const, dbCredentials: { url: pglitePath } }
		: { dbCredentials: { url } })
});
