import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { AppConfig } from '$lib/server/config';
import * as schema from './schema';

export { schema };
export type Schema = typeof schema;

/**
 * The database type used everywhere in the app. Both drivers (PGlite and postgres.js) and
 * transactions (`db.transaction(async (tx) => …)`) satisfy it, so service functions accept
 * either a database or a transaction.
 */
export type Database = PgDatabase<PgQueryResultHKT, Schema>;

export interface DatabaseHandle {
	db: Database;
	driver: AppConfig['database']['driver'];
	migrate(migrationsFolder?: string): Promise<void>;
	close(): Promise<void>;
}

export const MIGRATIONS_FOLDER = 'drizzle';

export class DatabaseLockedError extends Error {
	constructor(path: string, pid: number) {
		super(
			`The PGlite database at "${path}" is already open in another process (pid ${pid}).\n` +
				'PGlite supports a single process at a time. Stop the dev server before running database ' +
				'scripts, or switch DATABASE_URL to PostgreSQL (npm run db:up) to use both at once.'
		);
		this.name = 'DatabaseLockedError';
	}
}

export async function createDatabase(
	options: Pick<AppConfig['database'], 'url' | 'driver' | 'pglitePath' | 'poolMax'>
): Promise<DatabaseHandle> {
	if (options.driver === 'pglite') {
		const { PGlite } = await import('@electric-sql/pglite');
		const { drizzle } = await import('drizzle-orm/pglite');
		const { migrate } = await import('drizzle-orm/pglite/migrator');

		let releaseLock = () => {};
		let client;
		if (options.pglitePath) {
			const dataDir = resolve(options.pglitePath);
			mkdirSync(dirname(dataDir), { recursive: true });
			releaseLock = acquireProcessLock(`${dataDir}.lock`, dataDir);
			client = new PGlite(dataDir);
		} else {
			client = new PGlite();
		}
		await client.waitReady;
		const db = drizzle(client, { schema });

		return {
			db: db as unknown as Database,
			driver: 'pglite',
			migrate: (folder = MIGRATIONS_FOLDER) => migrate(db, { migrationsFolder: folder }),
			close: async () => {
				await client.close();
				releaseLock();
			}
		};
	}

	const { default: postgres } = await import('postgres');
	const { drizzle } = await import('drizzle-orm/postgres-js');
	const { migrate } = await import('drizzle-orm/postgres-js/migrator');

	const client = postgres(options.url, {
		max: options.poolMax,
		// Silence NOTICE messages such as "relation already exists, skipping" during migrations.
		onnotice: () => {}
	});
	const db = drizzle(client, { schema });

	return {
		db: db as unknown as Database,
		driver: 'postgres',
		migrate: (folder = MIGRATIONS_FOLDER) => migrate(db, { migrationsFolder: folder }),
		close: () => client.end({ timeout: 5 })
	};
}

/**
 * PGlite keeps the whole database in one process. Two processes opening the same directory
 * would corrupt it, so we hold a lock file next to the data directory for as long as it is open.
 */
function acquireProcessLock(lockPath: string, dataDir: string): () => void {
	const write = () => writeFileSync(lockPath, String(process.pid), { flag: 'wx' });
	try {
		write();
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
		const pid = Number(readFileSync(lockPath, 'utf8'));
		if (pid !== process.pid && isProcessAlive(pid)) throw new DatabaseLockedError(dataDir, pid);
		// Stale lock from a crashed process (or our own, after a dev-server hot reload).
		rmSync(lockPath, { force: true });
		write();
	}

	const release = () => {
		try {
			if (existsSync(lockPath) && Number(readFileSync(lockPath, 'utf8')) === process.pid) {
				rmSync(lockPath, { force: true });
			}
		} catch {
			// Best effort: a stale lock is detected and replaced on the next start.
		}
	};
	process.once('exit', release);
	return release;
}

function isProcessAlive(pid: number): boolean {
	if (!Number.isInteger(pid) || pid <= 0) return false;
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		// EPERM means the process exists but belongs to another user.
		return (error as NodeJS.ErrnoException).code === 'EPERM';
	}
}

/** Compares applied migrations with the migration journal in `drizzle/meta`. */
export async function countPendingMigrations(
	db: Database,
	migrationsFolder = MIGRATIONS_FOLDER
): Promise<number | null> {
	const journalPath = resolve(migrationsFolder, 'meta', '_journal.json');
	if (!existsSync(journalPath)) return null;
	const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as { entries: unknown[] };

	const exists = await db.execute<{ exists: boolean }>(
		sql`select to_regclass('drizzle.__drizzle_migrations') is not null as exists`
	);
	if (!rowsOf<{ exists: boolean }>(exists)[0]?.exists) return journal.entries.length;

	const applied = await db.execute<{ count: number }>(
		sql`select count(*)::int as count from drizzle.__drizzle_migrations`
	);
	return Math.max(
		0,
		journal.entries.length - Number(rowsOf<{ count: number }>(applied)[0]?.count ?? 0)
	);
}

/** postgres.js returns an array of rows, PGlite returns `{ rows }`. */
export function rowsOf<T>(result: unknown): T[] {
	if (Array.isArray(result)) return result as T[];
	return ((result as { rows?: T[] }).rows ?? []) as T[];
}
