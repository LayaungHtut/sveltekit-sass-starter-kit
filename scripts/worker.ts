import { loadConfig } from '../src/lib/server/config';
import { createServices } from '../src/lib/server/services/container';
import { runCleanup } from '../src/lib/server/services/maintenance';

/**
 * Background job worker.
 *
 *   npm run worker          # polls every 5 seconds until SIGINT/SIGTERM
 *   npm run worker -- --once # drains all due jobs and exits (cron-friendly)
 */
async function main() {
	const once = process.argv.includes('--once');
	const { config } = loadConfig(process.env, { defaultEnv: 'development' });
	const handle = await createServices(config);
	const { services } = handle;

	// Register built-in maintenance jobs. Add your own domain job handlers here.
	services.jobs.register('maintenance.cleanup', async () => {
		const result = await runCleanup(services);
		services.logger.info('Completed maintenance.cleanup job', { ...result });
	});

	if (once) {
		const count = await services.jobs.processAll(500);
		services.logger.info('Worker finished one-shot run', { processed: count });
		await handle.close();
		return;
	}

	services.logger.info('Background job worker started');
	const stop = services.jobs.startPolling(5_000);

	const shutdown = async () => {
		services.logger.info('Stopping background job worker...');
		stop();
		await handle.close();
		process.exit(0);
	};

	process.on('SIGINT', shutdown);
	process.on('SIGTERM', shutdown);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
