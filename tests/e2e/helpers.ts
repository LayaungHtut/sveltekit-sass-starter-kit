import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { DEMO_PASSWORD } from '../../src/lib/config/demo';

export { DEMO_PASSWORD };
export const MAILBOX_DIR = '.data/e2e/mailbox';

export async function signIn(page: Page, email: string, password = DEMO_PASSWORD) {
	await page.goto('/login');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page).toHaveURL(/\/app\//);
}

export async function signOut(page: Page) {
	await page.getByRole('button', { name: 'Open account menu' }).click();
	await page.getByRole('menuitem', { name: 'Sign out' }).click();
	await expect(page).toHaveURL(/\/login/);
}

export function uniqueEmail(prefix: string) {
	return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
}

interface MailboxMessage {
	to: string;
	subject: string;
	text: string;
	createdAt: string;
}

/** Waits for an email to `to` and returns the first link in it that contains `pathPart`. */
export async function linkFromMailbox(
	to: string,
	pathPart: string,
	timeoutMs = 10_000
): Promise<string> {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		let files: string[] = [];
		try {
			files = (await readdir(MAILBOX_DIR))
				.filter((file) => file.endsWith('.json'))
				.sort()
				.reverse();
		} catch {
			// The mailbox directory is created on the first email.
		}
		for (const file of files) {
			const message = JSON.parse(await readFile(join(MAILBOX_DIR, file), 'utf8')) as MailboxMessage;
			if (message.to !== to) continue;
			const link = message.text.match(/https?:\/\/\S+/g)?.find((url) => url.includes(pathPart));
			if (link) return link;
		}
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	throw new Error(`No email to ${to} with a link containing ${pathPart}`);
}
