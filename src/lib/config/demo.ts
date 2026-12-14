/**
 * Development seed accounts (created by `npm run db:seed`). These are fictional people using
 * the reserved example.com domain. The sign-in page lists them outside production so you can
 * explore the app quickly. Never create these accounts in production.
 */
export const DEMO_PASSWORD = 'saasforge-demo-2026';

export const DEMO_ACCOUNTS = [
	{
		key: 'avery',
		name: 'Avery Chen',
		email: 'avery@example.com',
		summary: 'Owner of Acme Labs (Pro)'
	},
	{
		key: 'jordan',
		name: 'Jordan Patel',
		email: 'jordan@example.com',
		summary: 'Admin in Acme Labs'
	},
	{ key: 'sam', name: 'Sam Rivera', email: 'sam@example.com', summary: 'Member of Acme Labs' },
	{
		key: 'morgan',
		name: 'Morgan Lee',
		email: 'morgan@example.com',
		summary: 'Owner of Riverbend Studio (Free)'
	}
] as const;

export type DemoAccountKey = (typeof DEMO_ACCOUNTS)[number]['key'];
