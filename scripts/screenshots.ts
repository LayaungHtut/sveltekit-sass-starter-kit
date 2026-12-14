/**
 * Captures real screenshots of the running app for the landing page, README and link previews.
 * Re-run it after changing branding or colors.
 *
 * Usage (with the dev server running on the seeded database):
 *   npm run dev            # in one terminal
 *   npm run screenshots    # in another  (BASE_URL defaults to http://127.0.0.1:5173)
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { DEMO_PASSWORD } from '$lib/config/demo';
import { runScript } from './lib/context';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const OUT = 'static/screenshots';

async function signIn(page: Page, email: string) {
	await page.goto(`${base}/login`);
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill(DEMO_PASSWORD);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await page.waitForURL(/\/app\//);
}

await runScript('Screenshots', async () => {
	mkdirSync(OUT, { recursive: true });
	const browser = await chromium.launch();
	try {
		for (const theme of ['light', 'dark'] as const) {
			const context = await browser.newContext({
				viewport: { width: 1440, height: 900 },
				colorScheme: theme,
				deviceScaleFactor: 1
			});
			const page = await context.newPage();
			await signIn(page, 'avery@example.com');
			await page.goto(`${base}/app/acme`, { waitUntil: 'networkidle' });
			await page.screenshot({ path: `${OUT}/dashboard-${theme}.png` });
			if (theme === 'light') {
				for (const [name, path] of [
					['projects', '/app/acme/projects'],
					['members', '/app/acme/members'],
					['audit-log', '/app/acme/audit-log'],
					['billing', '/app/acme/settings/billing']
				] as const) {
					await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
					await page.screenshot({ path: `${OUT}/${name}.png` });
				}
				await page.goto(`${base}/app/acme`, { waitUntil: 'networkidle' });
				await page.keyboard.press('Control+k');
				await page.keyboard.type('road');
				await page.getByRole('option', { name: /roadmap/i }).waitFor();
				await page.screenshot({ path: `${OUT}/command-palette.png` });
			}
			await context.close();
		}

		const mobile = await browser.newContext({
			viewport: { width: 390, height: 844 },
			deviceScaleFactor: 2,
			colorScheme: 'light'
		});
		const mobilePage = await mobile.newPage();
		await signIn(mobilePage, 'avery@example.com');
		await mobilePage.goto(`${base}/app/acme`, { waitUntil: 'networkidle' });
		await mobilePage.screenshot({ path: `${OUT}/mobile-dashboard.png` });
		await mobile.close();

		// Open Graph image (1200×630) from the real landing page hero.
		const og = await browser.newContext({
			viewport: { width: 1200, height: 630 },
			colorScheme: 'light'
		});
		const ogPage = await og.newPage();
		await ogPage.goto(`${base}/`, { waitUntil: 'networkidle' });
		await ogPage.screenshot({ path: 'static/og-image.png' });
		await og.close();

		console.log(`✔ Screenshots written to ${OUT}/ and static/og-image.png`);
	} finally {
		await browser.close();
	}
});
