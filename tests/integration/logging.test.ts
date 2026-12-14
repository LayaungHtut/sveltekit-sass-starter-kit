import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '$lib/server/auth/password';
import { users } from '$lib/server/db/schema';
import { createLogger, errorDetails } from '$lib/server/logger';
import { redact } from '$lib/server/redact';
import { setupTestContext, type TestContext } from './helpers';

/**
 * Drizzle wraps failed queries in an error whose message is "Failed query: … params: …" — the
 * bound values of the query. Those values include password hashes, emails, token hashes and IP
 * addresses, so an unexpected database error must never write them to the logs.
 */
let t: TestContext;

beforeAll(async () => {
	t = await setupTestContext();
});

afterAll(async () => {
	await t.close();
});

async function failingInsert(passwordHash: string): Promise<unknown> {
	try {
		// Violates the users_email_normalized check constraint (upper-case email).
		await t.services.db
			.insert(users)
			.values({ email: 'Secret.Person@Example.com', name: 'Secret Person', passwordHash });
	} catch (error) {
		return error;
	}
	throw new Error('Expected the insert to fail');
}

describe('logging of database errors', () => {
	it('never includes query parameters in logged error details', async () => {
		const passwordHash = await hashPassword('correct horse battery staple');
		const error = await failingInsert(passwordHash);
		// Precondition: the raw error really does carry the parameters.
		expect(String((error as Error).message)).toContain(passwordHash);

		const lines: string[] = [];
		const logger = createLogger({ level: 'debug', format: 'json', write: (_, l) => lines.push(l) });
		logger.error('Unhandled error', { error: errorDetails(error) });
		logger.error('Unhandled error (raw)', { error });

		const output = lines.join('\n');
		expect(output).not.toContain(passwordHash);
		expect(output).not.toContain('Secret.Person@Example.com');
		// The SQL text and the database's own error code remain available for debugging.
		expect(output).toContain('insert into');
		expect(output).toContain('23514');
	});

	it('redact() also strips parameters from errors nested in metadata', async () => {
		const passwordHash = await hashPassword('another passphrase entirely');
		const error = await failingInsert(passwordHash);
		expect(JSON.stringify(redact({ nested: { error } }))).not.toContain(passwordHash);
	});
});
