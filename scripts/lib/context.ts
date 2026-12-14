import { existsSync } from 'node:fs';
import { ConfigError, loadConfig, loadDatabaseConfig, type AppConfig } from '$lib/server/config';
import { createDatabase, DatabaseLockedError, type DatabaseHandle } from '$lib/server/db';

/**
 * Shared helpers for CLI scripts. Scripts run outside SvelteKit (via tsx), so they load `.env`
 * themselves and build configuration with the same `loadConfig()` the server uses.
 */

export function loadDotEnv(): void {
	if (existsSync('.env')) process.loadEnvFile('.env');
}

export function defaultEnv(): AppConfig['env'] {
	return process.env.NODE_ENV === 'production' ? 'production' : 'development';
}

export function loadScriptConfig(): AppConfig {
	loadDotEnv();
	const { config, warnings } = loadConfig(process.env, { defaultEnv: defaultEnv() });
	for (const warning of warnings) console.warn(`⚠ ${warning}`);
	return config;
}

export async function openDatabase(): Promise<DatabaseHandle> {
	loadDotEnv();
	return createDatabase(loadDatabaseConfig(process.env));
}

/** A deliberate refusal (unsafe target, missing confirmation): printed without a stack trace. */
export class ScriptRefusal extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'ScriptRefusal';
	}
}

/** Hosts that are safe to wipe or fill with demo data without an explicit --allow-remote. */
const LOCAL_DATABASE_HOSTS = ['localhost', '127.0.0.1', '::1', '[::1]', 'postgres', 'db'];

/** True for PGlite and for PostgreSQL on this machine or the Docker Compose service. */
export function isLocalDatabaseUrl(url: string): boolean {
	if (!url.startsWith('postgres')) return true;
	try {
		return LOCAL_DATABASE_HOSTS.includes(new URL(url).hostname);
	} catch {
		return false;
	}
}

/** Throws unless DATABASE_URL is local or the script was run with --allow-remote. */
export function assertLocalDatabase(action: string): void {
	const url = process.env.DATABASE_URL ?? '';
	if (isLocalDatabaseUrl(url) || hasFlag('allow-remote')) return;
	let host = 'an unknown host';
	try {
		host = `"${new URL(url).hostname}"`;
	} catch {
		// keep the generic description
	}
	throw new ScriptRefusal(
		`DATABASE_URL points to ${host}, not a local database. Refusing to ${action}.\n` +
			'If you really mean it, re-run with --allow-remote.'
	);
}

export function hasFlag(name: string): boolean {
	return process.argv.includes(`--${name}`);
}

export function flagValue(name: string): string | undefined {
	const prefix = `--${name}=`;
	const inline = process.argv.find((arg) => arg.startsWith(prefix));
	if (inline) return inline.slice(prefix.length);
	const index = process.argv.indexOf(`--${name}`);
	return index >= 0 ? process.argv[index + 1] : undefined;
}

/** Runs a script body with friendly handling of the errors buyers are most likely to hit. */
export async function runScript(name: string, body: () => Promise<void>): Promise<void> {
	try {
		await body();
	} catch (error) {
		if (
			error instanceof ConfigError ||
			error instanceof DatabaseLockedError ||
			error instanceof ScriptRefusal
		) {
			console.error(`\n✖ ${name} failed.\n\n${error.message}\n`);
		} else if (isConnectionRefused(error)) {
			console.error(
				`\n✖ ${name} failed: could not connect to PostgreSQL.\n\n` +
					'Is the database running? For the bundled Docker database run `npm run db:up`,\n' +
					'or switch DATABASE_URL to pglite:./.data/db for a zero-install local database.\n'
			);
		} else {
			console.error(`\n✖ ${name} failed.\n`);
			console.error(error);
		}
		process.exitCode = 1;
	}
}

function isConnectionRefused(error: unknown): boolean {
	const code = (error as { code?: string } | null)?.code;
	return code === 'ECONNREFUSED' || code === 'ENOTFOUND';
}
