import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './helpers';

/**
 * Automated accessibility checks (axe-core, WCAG 2.0/2.1/2.2 A and AA rules) on every main page,
 * in light and dark mode, plus the interactive states that only exist after a click.
 *
 * Automated rules catch roughly a third to a half of WCAG issues (contrast, names, labels,
 * landmarks, ARIA misuse). They do not replace keyboard and screen-reader testing by a person.
 */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoViolations(page: Page, context: string) {
	const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
	const summary = results.violations.map(
		(v) =>
			`${context}: ${v.id} (${v.impact}) — ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`
	);
	expect(summary).toEqual([]);
}

const PUBLIC_PAGES = ['/', '/login', '/register', '/forgot-password', '/docs', '/docs/api'];

const APP_PAGES = [
	'/app/acme',
	'/app/acme/projects',
	'/app/acme/projects/new',
	'/app/acme/members',
	'/app/acme/audit-log',
	'/app/acme/settings',
	'/app/acme/settings/api-keys',
	'/app/acme/settings/billing',
	'/app/settings/profile',
	'/app/settings/security',
	'/app/settings/account',
	'/app/settings/notifications',
	'/app/notifications',
	'/app/invitations'
];

for (const colorScheme of ['light', 'dark'] as const) {
	test.describe(`accessibility (${colorScheme} mode)`, () => {
		test.use({ colorScheme });

		test('public pages', async ({ page }) => {
			for (const path of PUBLIC_PAGES) {
				await page.goto(path);
				await expectNoViolations(page, path);
			}
		});

		test('application pages', async ({ page }) => {
			test.setTimeout(90_000);
			await signIn(page, 'avery@example.com');
			for (const path of APP_PAGES) {
				await page.goto(path);
				await expectNoViolations(page, path);
			}
			await page.goto('/app/acme/projects');
			await page.getByRole('link', { name: 'Webhooks' }).click();
			await expect(page.getByRole('heading', { name: 'Webhooks' })).toBeVisible();
			await expectNoViolations(page, 'project detail');
		});
	});
}

test.describe('accessibility of interactive states', () => {
	test('command palette and dialogs', async ({ page }) => {
		await signIn(page, 'avery@example.com');
		await page.goto('/app/acme');
		await page.keyboard.press('Control+k');
		await expect(page.getByRole('dialog')).toBeVisible();
		await page.keyboard.type('road');
		await expect(page.getByRole('option', { name: /roadmap/i })).toBeVisible();
		await expectNoViolations(page, 'command palette');
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toBeHidden();

		await page.goto('/app/acme/members');
		await page.getByRole('button', { name: 'Invite member' }).first().click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await expectNoViolations(page, 'invite dialog');
	});

	test('mobile navigation drawer', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await signIn(page, 'avery@example.com');
		await page
			.getByRole('button', { name: /open navigation|menu/i })
			.first()
			.click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await expectNoViolations(page, 'mobile drawer');
	});
});
