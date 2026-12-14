import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test.describe('authorization', () => {
	test('members do not see admin-only areas and are refused when they try', async ({ page }) => {
		await signIn(page, 'sam@example.com');
		await page.goto('/app/acme');
		const nav = page.getByRole('navigation', { name: 'Main' }).first();
		await expect(nav.getByRole('link', { name: 'Projects' })).toBeVisible();
		await expect(nav.getByRole('link', { name: 'Audit log' })).toHaveCount(0);

		const auditLog = await page.goto('/app/acme/audit-log');
		expect(auditLog?.status()).toBe(403);
		await expect(
			page.getByRole('heading', { name: 'You don’t have access to this' })
		).toBeVisible();

		const apiKeys = await page.goto('/app/acme/settings/api-keys');
		expect(apiKeys?.status()).toBe(403);
	});

	test('members cannot delete projects, even with a crafted request', async ({ page }) => {
		await signIn(page, 'sam@example.com');
		await page.goto('/app/acme/projects');
		await page.getByRole('link', { name: 'Webhooks' }).click();
		await expect(page.getByRole('heading', { name: 'Webhooks' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);

		const response = await page.request.post(`${page.url()}?/delete`, {
			headers: { origin: new URL(page.url()).origin, 'x-sveltekit-action': 'true' },
			form: {}
		});
		expect(response.status()).toBe(403);
		expect(await response.json()).toMatchObject({ type: 'error' });

		// The project is still there.
		await page.reload();
		await expect(page.getByRole('heading', { name: 'Webhooks' })).toBeVisible();
	});

	test('an organization you do not belong to looks like it does not exist', async ({ page }) => {
		await signIn(page, 'sam@example.com');
		const response = await page.goto('/app/riverbend');
		expect(response?.status()).toBe(404);
		const projects = await page.goto('/app/riverbend/projects');
		expect(projects?.status()).toBe(404);
	});

	test('a built server never serves the dev mailbox, even outside production', async ({
		request
	}) => {
		// This suite runs `node build` with APP_ENV=test and EMAIL_PROVIDER=mailbox, and the
		// request comes from 127.0.0.1 — the same situation as a misconfigured server behind a
		// reverse proxy on the same host.
		const response = await request.get('/dev/mailbox');
		expect(response.status()).toBe(404);
		expect(await response.text()).not.toContain('reset-password');
	});

	test('cross-site form posts are rejected (CSRF)', async ({ page }) => {
		await signIn(page, 'avery@example.com');
		const response = await page.request.post('/app/acme/projects/new', {
			headers: { origin: 'https://evil.example' },
			form: { name: 'CSRF attempt' }
		});
		expect(response.status()).toBe(403);
	});
});
