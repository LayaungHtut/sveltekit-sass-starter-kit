import { expect, test } from '@playwright/test';
import { linkFromMailbox, signIn, signOut, uniqueEmail } from './helpers';

test.describe('authentication', () => {
	test('registers, completes onboarding, signs out and back in', async ({ page }) => {
		const email = uniqueEmail('newcomer');
		const password = 'a-memorable-long-phrase';

		await page.goto('/register');
		await page.getByLabel('Full name').fill('Robin Newcomer');
		await page.getByLabel('Email').fill(email);
		await page.getByLabel('Password').fill(password);
		await page.getByRole('button', { name: 'Create account' }).click();

		// Onboarding step 1: workspace
		await expect(page).toHaveURL(/\/onboarding$/);
		await expect(page.getByRole('heading', { name: 'Welcome, Robin!' })).toBeVisible();
		await page.getByLabel('Organization name').fill('Robin Ventures');
		await page.getByRole('button', { name: 'Create and continue' }).click();

		// Step 2: profile (skip) and step 3: first project
		await expect(page).toHaveURL(/\/onboarding\/profile$/);
		await page.getByRole('link', { name: 'Skip', exact: true }).click();
		await expect(page).toHaveURL(/\/onboarding\/project$/);
		await page.getByLabel('Name').fill('Launch plan');
		await page.getByRole('button', { name: 'Create project and finish' }).click();

		await expect(page).toHaveURL(/\/app\/robin-ventures$/);
		await expect(page.getByRole('heading', { name: 'Welcome back, Robin' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Launch plan' })).toBeVisible();
		// Unverified accounts see the verification banner.
		await expect(page.getByText(`Verify ${email}`, { exact: false })).toBeVisible();

		await signOut(page);
		await signIn(page, email, password);
		await expect(page).toHaveURL(/\/app\/robin-ventures$/);
	});

	test('verifies the email address with the emailed link', async ({ page }) => {
		const email = uniqueEmail('verify');
		await page.goto('/register');
		await page.getByLabel('Full name').fill('Val Verify');
		await page.getByLabel('Email').fill(email);
		await page.getByLabel('Password').fill('another-long-phrase');
		await page.getByRole('button', { name: 'Create account' }).click();
		await expect(page).toHaveURL(/\/onboarding/);

		await page.goto(await linkFromMailbox(email, '/verify-email/'));
		await page.getByRole('button', { name: 'Verify email address' }).click();
		await expect(page.getByText('Your email address is verified.')).toBeVisible();
	});

	test('shows a generic error for wrong credentials', async ({ page }) => {
		await page.goto('/login');
		await page.getByLabel('Email').fill('avery@example.com');
		await page.getByLabel('Password', { exact: true }).fill('not-the-right-password');
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page.getByRole('alert')).toContainText('Invalid email or password.');
		await expect(page).toHaveURL(/\/login/);
	});

	test('validates registration input on the server', async ({ page }) => {
		await page.goto('/register');
		await page.getByLabel('Full name').fill('Short Password');
		await page.getByLabel('Email').fill(uniqueEmail('short'));
		await page.getByLabel('Password').fill('short');
		await page.getByRole('button', { name: 'Create account' }).click();
		await expect(page.getByText('Use at least 12 characters.')).toBeVisible();
	});

	test('redirects signed-out visitors to sign-in and back after signing in', async ({ page }) => {
		await page.goto('/app/acme/projects');
		await expect(page).toHaveURL(/\/login\?redirectTo=%2Fapp%2Facme%2Fprojects/);
		await page.getByLabel('Email').fill('avery@example.com');
		await page.getByLabel('Password', { exact: true }).fill('saasforge-demo-2026');
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page).toHaveURL(/\/app\/acme\/projects$/);
	});

	test('resets a forgotten password through the emailed link', async ({ page }) => {
		const email = uniqueEmail('forgetful');
		await page.goto('/register');
		await page.getByLabel('Full name').fill('Frankie Forgetful');
		await page.getByLabel('Email').fill(email);
		await page.getByLabel('Password').fill('first-long-password');
		await page.getByRole('button', { name: 'Create account' }).click();
		await expect(page).toHaveURL(/\/onboarding/);
		await page.context().clearCookies();

		await page.goto('/forgot-password');
		await page.getByLabel('Email').fill(email);
		await page.getByRole('button', { name: 'Send reset link' }).click();
		await expect(page.getByText('Check your inbox')).toBeVisible();

		await page.goto(await linkFromMailbox(email, '/reset-password/'));
		await page.getByLabel('New password', { exact: true }).fill('second-long-password');
		await page.getByLabel('Confirm new password').fill('second-long-password');
		await page.getByRole('button', { name: 'Reset password' }).click();
		await expect(page).toHaveURL(/\/onboarding/);

		await page.context().clearCookies();
		await signIn(page, email, 'second-long-password').catch(async () => {
			// New users without an organization land on onboarding instead of /app.
			await expect(page).toHaveURL(/\/onboarding/);
		});
	});
});
