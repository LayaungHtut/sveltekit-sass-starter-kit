import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig, loadDatabaseConfig } from '$lib/server/config';

const dev = { defaultEnv: 'development' as const };
const prod = { defaultEnv: 'production' as const };

const validProduction = {
	APP_URL: 'https://app.example.com',
	DATABASE_URL: 'postgres://u:p@db.example.com:5432/app',
	EMAIL_PROVIDER: 'resend',
	RESEND_API_KEY: 're_123',
	EMAIL_FROM: 'App <no-reply@example.com>',
	ORIGIN: 'https://app.example.com'
};

function issuesOf(fn: () => unknown): string[] {
	try {
		fn();
	} catch (error) {
		if (error instanceof ConfigError) return error.issues;
		throw error;
	}
	return [];
}

describe('loadConfig', () => {
	it('runs locally with only a PGlite DATABASE_URL', () => {
		const { config } = loadConfig({ DATABASE_URL: 'pglite:./.data/db' }, dev);
		expect(config).toMatchObject({
			env: 'development',
			appUrl: 'http://localhost:5173',
			database: { driver: 'pglite', pglitePath: './.data/db', autoMigrate: true },
			email: { provider: 'mailbox' },
			billing: { provider: 'none' },
			rateLimit: { store: 'memory', disabled: false }
		});
	});

	it('explains a missing DATABASE_URL', () => {
		expect(issuesOf(() => loadConfig({}, dev)).join()).toMatch(/DATABASE_URL.*\.env\.example/);
	});

	it('rejects unknown database URL schemes', () => {
		expect(issuesOf(() => loadConfig({ DATABASE_URL: 'mysql://x' }, dev)).join()).toMatch(
			/postgres/
		);
	});

	it('treats empty values as unset', () => {
		const { config } = loadConfig(
			{ DATABASE_URL: 'pglite:memory', EMAIL_PROVIDER: '', APP_URL: ' ' },
			dev
		);
		expect(config.email.provider).toBe('mailbox');
		expect(config.database.pglitePath).toBeNull();
	});

	it('accepts a complete production configuration with safe defaults', () => {
		const { config, warnings } = loadConfig(validProduction, prod);
		expect(config.isProduction).toBe(true);
		expect(config.rateLimit.store).toBe('postgres');
		expect(config.database.autoMigrate).toBe(false);
		expect(warnings).toEqual([]);
	});

	it('warns when ORIGIN is missing or does not match APP_URL in production', () => {
		const withoutOrigin: Record<string, string> = { ...validProduction };
		delete withoutOrigin.ORIGIN;
		expect(loadConfig(withoutOrigin, prod).warnings.join()).toMatch(/ORIGIN is not set.*403/);
		expect(
			loadConfig({ ...validProduction, ORIGIN: 'https://other.example.com' }, prod).warnings.join()
		).toMatch(/differs from APP_URL/);
	});

	it('refuses production setups that would silently break or weaken security', () => {
		const issues = issuesOf(() =>
			loadConfig(
				{
					DATABASE_URL: validProduction.DATABASE_URL,
					APP_URL: 'http://app.example.com',
					EMAIL_PROVIDER: 'mailbox',
					RATE_LIMIT_DISABLED: 'true'
				},
				prod
			)
		).join('\n');
		expect(issues).toMatch(/https/);
		expect(issues).toMatch(/EMAIL_PROVIDER/);
		expect(issues).toMatch(/RATE_LIMIT_DISABLED/);
	});

	it('requires provider credentials when a provider is selected', () => {
		const issues = issuesOf(() =>
			loadConfig(
				{ DATABASE_URL: 'pglite:memory', EMAIL_PROVIDER: 'postmark', BILLING_PROVIDER: 'stripe' },
				dev
			)
		).join('\n');
		expect(issues).toMatch(/POSTMARK_SERVER_TOKEN/);
		expect(issues).toMatch(/STRIPE_SECRET_KEY/);
		expect(issues).toMatch(/STRIPE_WEBHOOK_SECRET/);
		expect(issues).toMatch(/STRIPE_PRICE_PRO/);
	});

	it('parses feature flags', () => {
		const { config } = loadConfig(
			{ DATABASE_URL: 'pglite:memory', FEATURE_API_KEYS: 'false', FEATURE_BILLING: 'off' },
			dev
		);
		expect(config.features).toEqual({
			organizations: true,
			apiKeys: false,
			billing: false,
			notifications: true
		});
		expect(
			issuesOf(() =>
				loadConfig({ DATABASE_URL: 'pglite:memory', FEATURE_BILLING: 'maybe' }, dev)
			).join()
		).toMatch(/FEATURE_BILLING/);
	});

	it('warns (not fails) about single-process choices in production', () => {
		const { warnings } = loadConfig({ ...validProduction, RATE_LIMIT_STORE: 'memory' }, prod);
		expect(warnings.join()).toMatch(/per process/);
	});
});

describe('loadDatabaseConfig', () => {
	it('only needs DATABASE_URL (for migrations in release pipelines)', () => {
		expect(loadDatabaseConfig({ DATABASE_URL: 'postgres://localhost/app' }).driver).toBe(
			'postgres'
		);
		expect(() => loadDatabaseConfig({})).toThrow(ConfigError);
	});
});
