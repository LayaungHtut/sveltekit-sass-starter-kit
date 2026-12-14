import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the production build (`node build`, i.e. adapter-node) with a
 * dedicated PGlite database in .data/e2e that is reset and seeded before every run.
 * Emails go to .data/e2e/mailbox, which the tests read to follow reset links.
 */
const PORT = 4173;
export const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
	testDir: 'tests/e2e',
	testMatch: '**/*.e2e.ts',
	// One worker keeps the run deterministic and light on older machines.
	workers: 1,
	retries: process.env.CI ? 1 : 0,
	timeout: 30_000,
	reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
	use: {
		baseURL: BASE_URL,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure'
	},
	// `npm run test:e2e` runs Chromium only; `npm run test:e2e:all` also runs Firefox and WebKit.
	projects: [
		{ name: 'chromium', use: { ...devices['Desktop Chrome'] } },
		{ name: 'firefox', use: { ...devices['Desktop Firefox'] } },
		{ name: 'webkit', use: { ...devices['Desktop Safari'] } }
	],
	webServer: {
		command: 'npm run build && node --import tsx scripts/e2e/prepare.ts && node build',
		url: `${BASE_URL}/api/health`,
		reuseExistingServer: false,
		timeout: 240_000,
		stdout: 'ignore',
		stderr: 'pipe',
		env: {
			APP_ENV: 'test',
			APP_URL: BASE_URL,
			DATABASE_URL: 'pglite:./.data/e2e/db',
			EMAIL_PROVIDER: 'mailbox',
			MAILBOX_DIR: '.data/e2e/mailbox',
			STORAGE_LOCAL_DIR: '.data/e2e/uploads',
			RATE_LIMIT_DISABLED: 'true',
			LOG_LEVEL: 'warn',
			// adapter-node settings
			HOST: '127.0.0.1',
			PORT: String(PORT),
			ORIGIN: BASE_URL,
			BODY_SIZE_LIMIT: '2M'
		}
	}
});
