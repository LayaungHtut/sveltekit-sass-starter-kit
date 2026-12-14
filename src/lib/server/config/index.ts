import { z } from 'zod';
import {
	FEATURE_FLAG_NAMES,
	FEATURE_FLAGS,
	featureEnvName,
	type FeatureFlags
} from '$lib/config/features';
import { brand } from '$lib/config/brand';
import { PAID_PLAN_IDS, type PlanId } from '$lib/config/plans';

/**
 * Centralized, validated configuration.
 *
 * `loadConfig()` is a pure function of an env record so the SvelteKit server, CLI scripts and
 * tests all share one implementation. Nothing else in the codebase should read `process.env`.
 * Every variable is documented in `.env.example` and docs/configuration.md.
 */

export type AppEnv = 'development' | 'test' | 'production';
export type DatabaseDriver = 'pglite' | 'postgres';
export type EmailProvider = 'log' | 'mailbox' | 'resend' | 'postmark';
export type BillingProviderName = 'none' | 'stripe';
export type StorageProviderName = 'local' | 's3' | 'none';
export type RateLimitStore = 'memory' | 'postgres';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface AppConfig {
	env: AppEnv;
	isProduction: boolean;
	/** Absolute origin used for links in emails and canonical URLs, without a trailing slash. */
	appUrl: string;
	logLevel: LogLevel;
	database: {
		url: string;
		driver: DatabaseDriver;
		/** Directory for PGlite data, or `null` for an in-memory PGlite database. */
		pglitePath: string | null;
		autoMigrate: boolean;
		poolMax: number;
	};
	email: {
		provider: EmailProvider;
		from: string;
		mailboxDir: string;
		resendApiKey: string | null;
		postmarkServerToken: string | null;
	};
	billing: {
		provider: BillingProviderName;
		stripe: {
			secretKey: string;
			webhookSecret: string;
			prices: Record<PlanId, string | undefined>;
		} | null;
	};
	storage: {
		provider: StorageProviderName;
		localDir: string;
		s3: {
			bucket: string;
			region: string;
			accessKeyId: string;
			secretAccessKey: string;
			endpoint: string | null;
			forcePathStyle: boolean;
			prefix: string | null;
		} | null;
	};
	rateLimit: {
		store: RateLimitStore;
		disabled: boolean;
	};
	oauth: {
		google: { clientId: string; clientSecret: string } | null;
		github: { clientId: string; clientSecret: string } | null;
	};
	features: FeatureFlags;
}

export class ConfigError extends Error {
	constructor(public readonly issues: string[]) {
		super(
			`Invalid configuration:\n${issues.map((issue) => `  • ${issue}`).join('\n')}\n\n` +
				'See .env.example and docs/configuration.md for every supported variable.'
		);
		this.name = 'ConfigError';
	}
}

const BOOLEAN_TRUE = ['true', '1', 'yes', 'on'];
const BOOLEAN_VALUES = [...BOOLEAN_TRUE, 'false', '0', 'no', 'off'];

const booleanish = z
	.string()
	.refine((value) => BOOLEAN_VALUES.includes(value.toLowerCase()), {
		message: `must be one of: ${BOOLEAN_VALUES.join(', ')}`
	})
	.transform((value) => BOOLEAN_TRUE.includes(value.toLowerCase()));

const envSchema = z.object({
	APP_ENV: z.enum(['development', 'test', 'production']).optional(),
	APP_URL: z.url({ protocol: /^https?$/ }).optional(),
	LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).optional(),

	DATABASE_URL: z.string({
		error: 'is not set. Copy .env.example to .env (it defaults to a local PGlite database).'
	}),
	DATABASE_AUTO_MIGRATE: booleanish.optional(),
	DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).optional(),

	EMAIL_PROVIDER: z.enum(['log', 'mailbox', 'resend', 'postmark']).optional(),
	EMAIL_FROM: z.string().optional(),
	MAILBOX_DIR: z.string().optional(),
	RESEND_API_KEY: z.string().optional(),
	POSTMARK_SERVER_TOKEN: z.string().optional(),

	BILLING_PROVIDER: z.enum(['none', 'stripe']).optional(),
	STRIPE_SECRET_KEY: z.string().optional(),
	STRIPE_WEBHOOK_SECRET: z.string().optional(),

	STORAGE_PROVIDER: z.enum(['local', 's3', 'none']).optional(),
	STORAGE_LOCAL_DIR: z.string().optional(),
	S3_BUCKET: z.string().optional(),
	S3_REGION: z.string().optional(),
	S3_ACCESS_KEY_ID: z.string().optional(),
	S3_SECRET_ACCESS_KEY: z.string().optional(),
	S3_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(),
	S3_FORCE_PATH_STYLE: booleanish.optional(),
	S3_PREFIX: z.string().optional(),

	RATE_LIMIT_STORE: z.enum(['memory', 'postgres']).optional(),
	RATE_LIMIT_DISABLED: booleanish.optional(),

	OAUTH_GOOGLE_CLIENT_ID: z.string().optional(),
	OAUTH_GOOGLE_CLIENT_SECRET: z.string().optional(),
	OAUTH_GITHUB_CLIENT_ID: z.string().optional(),
	OAUTH_GITHUB_CLIENT_SECRET: z.string().optional()
});

export type RawEnv = Record<string, string | undefined>;

export interface LoadConfigOptions {
	/** Environment to assume when APP_ENV is not set (the SvelteKit server passes `dev`). */
	defaultEnv: AppEnv;
}

export interface LoadedConfig {
	config: AppConfig;
	/** Non-fatal problems worth logging at startup. */
	warnings: string[];
}

export function loadConfig(rawEnv: RawEnv, options: LoadConfigOptions): LoadedConfig {
	// Treat empty strings (e.g. `FOO=` in .env) as "not set".
	const env: RawEnv = Object.fromEntries(
		Object.entries(rawEnv).map(([key, value]) => [
			key,
			value?.trim() === '' ? undefined : value?.trim()
		])
	);

	const parsed = envSchema.safeParse(env);
	const issues: string[] = [];
	const warnings: string[] = [];

	if (!parsed.success) {
		for (const issue of parsed.error.issues) {
			issues.push(`${issue.path.join('.')} ${issue.message}`);
		}
	}

	const features = resolveFeatureFlags(env, issues);

	if (!parsed.success) throw new ConfigError(issues);
	const e = parsed.data;

	const appEnv: AppEnv = e.APP_ENV ?? options.defaultEnv;
	const isProduction = appEnv === 'production';

	// --- App URL ---------------------------------------------------------------------------
	let appUrl = e.APP_URL ?? 'http://localhost:5173';
	if (!e.APP_URL) {
		if (isProduction) {
			issues.push('APP_URL is required in production (e.g. https://app.example.com).');
		}
	}
	appUrl = appUrl.replace(/\/+$/, '');
	if (isProduction && e.APP_URL) {
		const url = new URL(appUrl);
		const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
		if (url.protocol !== 'https:' && !isLocal) {
			issues.push('APP_URL must use https:// in production.');
		}
		// adapter-node reads ORIGIN itself; without it, SvelteKit derives the origin from the
		// request, which behind a TLS-terminating proxy is http:// — every form post then fails
		// the CSRF origin check with 403.
		const origin = env.ORIGIN?.replace(/\/+$/, '');
		if (!origin && !env.PROTOCOL_HEADER) {
			warnings.push(
				`ORIGIN is not set. Behind a proxy, set ORIGIN=${appUrl} or form submissions will be rejected with 403 (see docs/deployment.md).`
			);
		} else if (origin && origin !== appUrl) {
			warnings.push(`ORIGIN (${origin}) differs from APP_URL (${appUrl}); they should match.`);
		}
	}

	// --- Database ----------------------------------------------------------------------------
	const database = parseDatabaseUrl(e.DATABASE_URL, issues);
	if (isProduction && database?.driver === 'pglite') {
		warnings.push(
			'DATABASE_URL points to PGlite in production. PGlite is single-process and intended for development; use PostgreSQL for production deployments.'
		);
	}
	const autoMigrate = e.DATABASE_AUTO_MIGRATE ?? (database?.driver === 'pglite' && !isProduction);
	if (autoMigrate && isProduction) {
		warnings.push(
			'DATABASE_AUTO_MIGRATE is enabled in production. Prefer running `npm run db:migrate` as a release step.'
		);
	}

	// --- Email -------------------------------------------------------------------------------
	const emailProvider: EmailProvider = e.EMAIL_PROVIDER ?? (isProduction ? 'log' : 'mailbox');
	if (isProduction && (emailProvider === 'log' || emailProvider === 'mailbox')) {
		issues.push(
			`EMAIL_PROVIDER must be a delivery provider in production (resend or postmark); "${emailProvider}" would never deliver password-reset or verification emails.`
		);
	}
	if (emailProvider === 'resend' && !e.RESEND_API_KEY) {
		issues.push('RESEND_API_KEY is required when EMAIL_PROVIDER=resend.');
	}
	if (emailProvider === 'postmark' && !e.POSTMARK_SERVER_TOKEN) {
		issues.push('POSTMARK_SERVER_TOKEN is required when EMAIL_PROVIDER=postmark.');
	}
	const emailFrom = e.EMAIL_FROM ?? `${brand.name} <no-reply@localhost>`;
	if ((emailProvider === 'resend' || emailProvider === 'postmark') && !e.EMAIL_FROM) {
		issues.push(
			'EMAIL_FROM is required for real email providers (e.g. "Acme <no-reply@acme.com>").'
		);
	}

	// --- Billing -----------------------------------------------------------------------------
	const billingProvider: BillingProviderName = e.BILLING_PROVIDER ?? 'none';
	let stripe: AppConfig['billing']['stripe'] = null;
	if (billingProvider === 'stripe') {
		if (!e.STRIPE_SECRET_KEY)
			issues.push('STRIPE_SECRET_KEY is required when BILLING_PROVIDER=stripe.');
		if (!e.STRIPE_WEBHOOK_SECRET) {
			issues.push('STRIPE_WEBHOOK_SECRET is required when BILLING_PROVIDER=stripe.');
		}
		const prices = {} as Record<PlanId, string | undefined>;
		for (const planId of PAID_PLAN_IDS) {
			const name = `STRIPE_PRICE_${planId.toUpperCase()}`;
			prices[planId] = env[name];
			if (!env[name])
				issues.push(`${name} is required when BILLING_PROVIDER=stripe (a Stripe Price ID).`);
		}
		stripe = {
			secretKey: e.STRIPE_SECRET_KEY ?? '',
			webhookSecret: e.STRIPE_WEBHOOK_SECRET ?? '',
			prices
		};
	}

	// --- Rate limiting -----------------------------------------------------------------------
	const rateLimitDisabled = e.RATE_LIMIT_DISABLED ?? false;
	if (rateLimitDisabled && isProduction) {
		issues.push('RATE_LIMIT_DISABLED cannot be enabled in production.');
	}
	const rateLimitStore: RateLimitStore =
		e.RATE_LIMIT_STORE ?? (isProduction ? 'postgres' : 'memory');
	if (isProduction && rateLimitStore === 'memory') {
		warnings.push(
			'RATE_LIMIT_STORE=memory keeps counters per process. Limits are not shared across instances and reset on restart.'
		);
	}

	// --- Storage -----------------------------------------------------------------------------
	const storageProvider: StorageProviderName = e.STORAGE_PROVIDER ?? 'local';
	let s3Storage: AppConfig['storage']['s3'] = null;
	if (storageProvider === 's3') {
		if (!e.S3_BUCKET) issues.push('S3_BUCKET is required when STORAGE_PROVIDER=s3.');
		if (!e.S3_REGION) issues.push('S3_REGION is required when STORAGE_PROVIDER=s3.');
		if (!e.S3_ACCESS_KEY_ID) issues.push('S3_ACCESS_KEY_ID is required when STORAGE_PROVIDER=s3.');
		if (!e.S3_SECRET_ACCESS_KEY) {
			issues.push('S3_SECRET_ACCESS_KEY is required when STORAGE_PROVIDER=s3.');
		}
		s3Storage = {
			bucket: e.S3_BUCKET ?? '',
			region: e.S3_REGION ?? '',
			accessKeyId: e.S3_ACCESS_KEY_ID ?? '',
			secretAccessKey: e.S3_SECRET_ACCESS_KEY ?? '',
			endpoint: e.S3_ENDPOINT ?? null,
			forcePathStyle: e.S3_FORCE_PATH_STYLE ?? Boolean(e.S3_ENDPOINT),
			prefix: e.S3_PREFIX ?? null
		};
	}

	// --- OAuth -------------------------------------------------------------------------------
	let googleOAuth: AppConfig['oauth']['google'] = null;
	if (e.OAUTH_GOOGLE_CLIENT_ID || e.OAUTH_GOOGLE_CLIENT_SECRET) {
		if (!e.OAUTH_GOOGLE_CLIENT_ID || !e.OAUTH_GOOGLE_CLIENT_SECRET) {
			issues.push('OAUTH_GOOGLE_CLIENT_ID and OAUTH_GOOGLE_CLIENT_SECRET must both be set.');
		} else {
			googleOAuth = {
				clientId: e.OAUTH_GOOGLE_CLIENT_ID,
				clientSecret: e.OAUTH_GOOGLE_CLIENT_SECRET
			};
		}
	}
	let githubOAuth: AppConfig['oauth']['github'] = null;
	if (e.OAUTH_GITHUB_CLIENT_ID || e.OAUTH_GITHUB_CLIENT_SECRET) {
		if (!e.OAUTH_GITHUB_CLIENT_ID || !e.OAUTH_GITHUB_CLIENT_SECRET) {
			issues.push('OAUTH_GITHUB_CLIENT_ID and OAUTH_GITHUB_CLIENT_SECRET must both be set.');
		} else {
			githubOAuth = {
				clientId: e.OAUTH_GITHUB_CLIENT_ID,
				clientSecret: e.OAUTH_GITHUB_CLIENT_SECRET
			};
		}
	}

	if (issues.length > 0 || !database) throw new ConfigError(issues);

	return {
		config: {
			env: appEnv,
			isProduction,
			appUrl,
			logLevel: e.LOG_LEVEL ?? (appEnv === 'development' ? 'debug' : 'info'),
			database: { ...database, autoMigrate, poolMax: e.DATABASE_POOL_MAX ?? 10 },
			email: {
				provider: emailProvider,
				from: emailFrom,
				mailboxDir: e.MAILBOX_DIR ?? '.data/mailbox',
				resendApiKey: e.RESEND_API_KEY ?? null,
				postmarkServerToken: e.POSTMARK_SERVER_TOKEN ?? null
			},
			billing: { provider: billingProvider, stripe },
			storage: {
				provider: storageProvider,
				localDir: e.STORAGE_LOCAL_DIR ?? '.data/uploads',
				s3: s3Storage
			},
			rateLimit: { store: rateLimitStore, disabled: rateLimitDisabled },
			oauth: { google: googleOAuth, github: githubOAuth },
			features
		},
		warnings
	};
}

/**
 * Only the database settings — for scripts such as `db:migrate` that must run even when other
 * production settings (email provider, billing…) are not present in the environment.
 */
export function loadDatabaseConfig(rawEnv: RawEnv): AppConfig['database'] {
	const issues: string[] = [];
	const url = rawEnv.DATABASE_URL?.trim();
	if (!url) {
		throw new ConfigError([
			'DATABASE_URL is not set. Copy .env.example to .env (it defaults to a local PGlite database).'
		]);
	}
	const database = parseDatabaseUrl(url, issues);
	if (!database) throw new ConfigError(issues);
	return { ...database, autoMigrate: false, poolMax: 2 };
}

function parseDatabaseUrl(
	url: string,
	issues: string[]
): Pick<AppConfig['database'], 'url' | 'driver' | 'pglitePath'> | null {
	if (url.startsWith('postgres://') || url.startsWith('postgresql://')) {
		return { url, driver: 'postgres', pglitePath: null };
	}
	if (url.startsWith('pglite:')) {
		const target = url.slice('pglite:'.length);
		if (!target) {
			issues.push(
				'DATABASE_URL "pglite:" needs a directory (pglite:./.data/db) or "pglite:memory".'
			);
			return null;
		}
		return { url, driver: 'pglite', pglitePath: target === 'memory' ? null : target };
	}
	issues.push(
		'DATABASE_URL must start with postgres://, postgresql:// or pglite: (e.g. pglite:./.data/db for local development).'
	);
	return null;
}

function resolveFeatureFlags(env: RawEnv, issues: string[]): FeatureFlags {
	const flags = {} as FeatureFlags;
	for (const flag of FEATURE_FLAG_NAMES) {
		const name = featureEnvName(flag);
		const raw = env[name];
		if (raw === undefined) {
			flags[flag] = FEATURE_FLAGS[flag].default;
			continue;
		}
		const parsed = booleanish.safeParse(raw);
		if (parsed.success) {
			flags[flag] = parsed.data;
		} else {
			issues.push(`${name} must be true or false.`);
			flags[flag] = FEATURE_FLAGS[flag].default;
		}
	}
	return flags;
}
