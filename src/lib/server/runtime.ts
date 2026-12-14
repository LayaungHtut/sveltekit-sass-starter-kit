import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import { brand } from '$lib/config/brand';
import { loadConfig } from '$lib/server/config';
import { countPendingMigrations } from '$lib/server/db';
import {
	createServices,
	type AppServices,
	type ServicesHandle
} from '$lib/server/services/container';

/**
 * The SvelteKit server's service container.
 *
 * This is the only module that reads environment variables (via `$env/dynamic/private`) and
 * the only module that holds application-wide state. It is created once by the `init` hook in
 * `src/hooks.server.ts`; the instance is kept on `globalThis` so Vite hot reloads in
 * development reuse the same database connection instead of opening a new one on every edit.
 */
const RUNTIME = Symbol.for('saasforge.runtime');

interface RuntimeState {
	promise?: Promise<ServicesHandle>;
	handle?: ServicesHandle;
}

function state(): RuntimeState {
	const g = globalThis as typeof globalThis & { [RUNTIME]?: RuntimeState };
	g[RUNTIME] ??= {};
	return g[RUNTIME];
}

export function initRuntime(): Promise<ServicesHandle> {
	const current = state();
	current.promise ??= boot().then(
		(handle) => {
			current.handle = handle;
			return handle;
		},
		(error) => {
			// Allow the next request to retry (e.g. after the database comes up).
			current.promise = undefined;
			throw error;
		}
	);
	return current.promise;
}

/** Synchronous access for loads, actions and endpoints (the handle hook awaits `initRuntime`). */
export function useServices(): AppServices {
	const handle = state().handle;
	if (!handle)
		throw new Error(
			'Runtime not initialized — useServices() was called before initRuntime() finished.'
		);
	return handle.services;
}

async function boot(): Promise<ServicesHandle> {
	const { config, warnings } = loadConfig(env, { defaultEnv: dev ? 'development' : 'production' });
	const handle = await createServices(config);
	const { logger } = handle.services;

	for (const warning of warnings) logger.warn(warning);
	if (!dev && !config.isProduction) {
		logger.warn(
			`This production build is running with APP_ENV=${config.env}. Development defaults apply (for example, EMAIL_PROVIDER defaults to the local mailbox, so emails are not delivered). Leave APP_ENV unset or set it to "production" for any deployment.`
		);
	}

	if (config.database.autoMigrate) {
		await handle.database.migrate();
		logger.debug('Database migrations are up to date');
	} else {
		const pending = await countPendingMigrations(handle.services.db).catch(() => null);
		if (pending) {
			logger.warn(
				`${pending} database migration(s) have not been applied. Run \`npm run db:migrate\`.`
			);
		}
	}

	logger.info(`${brand.name} started`, {
		env: config.env,
		database: config.database.driver,
		email: config.email.provider,
		billing: config.billing.provider,
		rateLimit: config.rateLimit.disabled ? 'disabled' : config.rateLimit.store,
		storage: config.storage.provider
	});
	return handle;
}
