import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test.describe('organizations', () => {
	test('creates an organization and switches between organizations', async ({ page }) => {
		await signIn(page, 'morgan@example.com');
		await page.goto('/app/organizations/new');
		const name = `Morgan Lab ${Date.now()}`;
		await page.getByLabel('Organization name').fill(name);
		await page.getByRole('button', { name: 'Create organization' }).click();
		await expect(page.getByRole('heading', { name: 'Welcome back, Morgan' })).toBeVisible();
		await expect(page.getByText(`Here’s what’s happening in ${name}.`)).toBeVisible();

		// Switch back with the organization switcher.
		await page.getByRole('button', { name: new RegExp(name) }).click();
		await page.getByRole('menuitem', { name: 'Riverbend Studio' }).click();
		await expect(page).toHaveURL(/\/app\/riverbend$/);
		await expect(page.getByText('Here’s what’s happening in Riverbend Studio.')).toBeVisible();
	});

	test('invites a member and shows the pending invitation', async ({ page }) => {
		await signIn(page, 'avery@example.com');
		await page.goto('/app/acme/members');
		await page.getByRole('button', { name: 'Invite member' }).click();
		const dialog = page.getByRole('dialog', { name: 'Invite a member' });
		const email = `teammate-${Date.now()}@example.com`;
		await dialog.getByLabel('Email address').fill(email);
		await dialog.getByRole('button', { name: 'Send invitation' }).click();
		await expect(page.getByText(`Invitation sent to ${email}.`)).toBeVisible();
		await expect(page.getByText(email, { exact: true })).toBeVisible();
	});

	test('changes a member’s role', async ({ page }) => {
		await signIn(page, 'avery@example.com');
		await page.goto('/app/acme/members');
		const samRow = page.getByRole('listitem').filter({ hasText: 'sam@example.com' });
		await samRow.getByRole('button', { name: /change role/ }).click();
		await page.getByRole('menuitem', { name: /^Admin/ }).click();
		await expect(page.getByText('Role updated.')).toBeVisible();
		await expect(samRow.getByRole('button', { name: /Admin/ })).toBeVisible();

		// Put it back so other tests see the seeded roles.
		await samRow.getByRole('button', { name: /change role/ }).click();
		await page.getByRole('menuitem', { name: /^Member/ }).click();
		await expect(samRow.getByRole('button', { name: /Member/ })).toBeVisible();
	});
});
