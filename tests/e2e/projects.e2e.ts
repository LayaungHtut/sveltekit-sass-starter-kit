import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test.describe('projects', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page, 'avery@example.com');
	});

	test('creates, edits, archives, restores and deletes a project', async ({ page }) => {
		const name = `E2E project ${Date.now()}`;
		await page.goto('/app/acme/projects/new');
		await page.getByLabel('Name').fill(name);
		await page.getByLabel(/Description/).fill('Created by Playwright');
		await page.getByRole('button', { name: 'Create project' }).click();
		await expect(page.getByRole('heading', { name })).toBeVisible();
		await expect(page.getByText(`Project “${name}” created.`)).toBeVisible();

		await page.getByLabel(/Description/).fill('Edited by Playwright');
		await page.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.getByText('Project saved.')).toBeVisible();

		await page.getByRole('button', { name: 'Archive' }).click();
		await expect(page.getByText('This project is archived')).toBeVisible();
		await page.getByRole('button', { name: 'Restore' }).click();
		await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible();

		await page.getByRole('button', { name: 'Delete' }).click();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('button', { name: 'Delete project' }).click();
		await expect(page).toHaveURL(/\/app\/acme\/projects$/);
		await expect(page.getByText('Project deleted.')).toBeVisible();
		await expect(page.getByRole('link', { name })).toHaveCount(0);
	});

	test('searches, filters and paginates', async ({ page }) => {
		await page.goto('/app/acme/projects?status=all');
		await expect(page.getByRole('navigation', { name: 'Projects pages' })).toBeVisible();

		await page.getByRole('searchbox', { name: 'Search projects' }).fill('roadmap');
		await expect(page).toHaveURL(/q=roadmap/);
		await expect(page.getByRole('link', { name: 'Q3 roadmap' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Webhooks' })).toHaveCount(0);

		await page.goto('/app/acme/projects?q=zzz-no-match');
		await expect(page.getByText('No matching projects')).toBeVisible();
	});

	test('shows a friendly 404 for unknown projects', async ({ page }) => {
		const response = await page.goto('/app/acme/projects/00000000-0000-0000-0000-000000000000');
		expect(response?.status()).toBe(404);
		await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
	});
});
