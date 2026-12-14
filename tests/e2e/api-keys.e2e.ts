import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test.describe('API keys and the REST API', () => {
	test('creates a key in the UI, uses it, and revokes it', async ({ page, request }) => {
		await signIn(page, 'avery@example.com');
		await page.goto('/app/acme/settings/api-keys');
		await page.getByRole('button', { name: 'Create key' }).click();
		const dialog = page.getByRole('dialog', { name: 'Create API key' });
		const name = `E2E key ${Date.now()}`;
		await dialog.getByLabel('Name').fill(name);
		await dialog.getByLabel(/projects:write/).check();
		await dialog.getByRole('button', { name: 'Create key' }).click();

		const secret = (await page.locator('#new-key-heading ~ div code').textContent())?.trim() ?? '';
		expect(secret).toMatch(/^sfk_[A-Za-z0-9_-]{43}$/);

		const headers = { authorization: `Bearer ${secret}` };
		const me = await request.get('/api/v1/me', { headers });
		expect(me.status()).toBe(200);
		expect(await me.json()).toMatchObject({ data: { organization: { slug: 'acme' } } });

		const created = await request.post('/api/v1/projects', {
			headers,
			data: { name: 'Made with a key' }
		});
		expect(created.status()).toBe(201);

		const unauthorized = await request.get('/api/v1/projects');
		expect(unauthorized.status()).toBe(401);

		// Revoke in the UI; the key stops working immediately.
		await page.getByRole('button', { name: 'Done' }).click();
		await page
			.getByRole('listitem')
			.filter({ hasText: name })
			.getByRole('button', { name: 'Revoke' })
			.click();
		await page.getByRole('dialog').getByRole('button', { name: 'Revoke key' }).click();
		await expect(page.getByText('API key revoked.', { exact: false })).toBeVisible();
		expect((await request.get('/api/v1/me', { headers })).status()).toBe(401);
	});
});

test.describe('command palette', () => {
	test('opens with the keyboard and navigates to a searched project', async ({ page }) => {
		await signIn(page, 'avery@example.com');
		await page.goto('/app/acme');
		await page.keyboard.press('Control+k');
		const input = page.getByRole('combobox', { name: /Search commands/ });
		await expect(input).toBeFocused();
		await input.fill('Webhooks');
		await expect(page.getByRole('option', { name: /Webhooks/ })).toBeVisible();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(/\/app\/acme\/projects\/[0-9a-f-]{36}$/);
		await expect(page.getByRole('heading', { name: 'Webhooks' })).toBeVisible();
	});
});
