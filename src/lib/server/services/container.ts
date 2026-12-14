import { createBillingProviderFromConfig, type BillingProvider } from '$lib/server/billing';
import type { AppConfig } from '$lib/server/config';
import { createDatabase, type Database, type DatabaseHandle } from '$lib/server/db';
import {
	createEmailService,
	createTransportFromConfig,
	type EmailService
} from '$lib/server/email';
import { createJobQueue, type JobQueue } from '$lib/server/jobs';
import { createLogger, type Logger } from '$lib/server/logger';
import {
	createMemoryStore,
	createPostgresStore,
	createRateLimiter,
	type RateLimiter
} from '$lib/server/rate-limit';
import { createNotificationBus, type NotificationBus } from '$lib/server/realtime';
import { createLocalStorage, type StorageProvider } from '$lib/server/storage';
import { createS3Storage } from '$lib/server/storage/s3';

/**
 * Everything business logic needs from the outside world. Service functions receive this
 * object (or the parts they need) instead of importing singletons, which keeps them testable:
 * integration tests build a container on an in-memory PostgreSQL (PGlite) database.
 */
export interface AppServices {
	config: AppConfig;
	db: Database;
	logger: Logger;
	email: EmailService;
	billing: BillingProvider;
	rateLimiter: RateLimiter;
	/** `null` when STORAGE_PROVIDER=none (avatar uploads are disabled). */
	storage: StorageProvider | null;
	jobs: JobQueue;
	realtime: NotificationBus;
}

export interface ServicesHandle {
	services: AppServices;
	database: DatabaseHandle;
	close(): Promise<void>;
}

export interface ServiceOverrides {
	database?: DatabaseHandle;
	logger?: Logger;
	email?: EmailService;
	billing?: BillingProvider;
	rateLimiter?: RateLimiter;
	storage?: StorageProvider | null;
	jobs?: JobQueue;
	realtime?: NotificationBus;
}

export async function createServices(
	config: AppConfig,
	overrides: ServiceOverrides = {}
): Promise<ServicesHandle> {
	const logger =
		overrides.logger ??
		createLogger({
			level: config.logLevel,
			format: config.env === 'development' ? 'pretty' : 'json'
		});

	const database = overrides.database ?? (await createDatabase(config.database));

	const email =
		overrides.email ??
		createEmailService(createTransportFromConfig(config.email, logger), config.email.from, logger);

	const rateLimiter =
		overrides.rateLimiter ??
		createRateLimiter(
			config.rateLimit.store === 'postgres'
				? createPostgresStore(database.db)
				: createMemoryStore(),
			{ disabled: config.rateLimit.disabled }
		);

	const storage =
		overrides.storage !== undefined
			? overrides.storage
			: config.storage.provider === 'local'
				? createLocalStorage(config.storage.localDir)
				: config.storage.provider === 's3' && config.storage.s3
					? createS3Storage(config.storage.s3)
					: null;

	const jobs = overrides.jobs ?? createJobQueue(database.db, logger);
	const realtime = overrides.realtime ?? createNotificationBus();

	const services: AppServices = {
		config,
		db: database.db,
		logger,
		email,
		billing: overrides.billing ?? createBillingProviderFromConfig(config.billing),
		rateLimiter,
		storage,
		jobs,
		realtime
	};

	return { services, database, close: () => database.close() };
}
