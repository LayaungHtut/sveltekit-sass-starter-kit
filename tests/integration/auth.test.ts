import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validateSessionToken } from '$lib/server/auth/sessions';
import { auditLogs, sessions, users } from '$lib/server/db/schema';
import {
	ConflictError,
	RateLimitError,
	UnauthorizedError,
	ValidationError
} from '$lib/server/errors';
import {
	changePassword,
	confirmEmailChange,
	findUserByEmail,
	loginUser,
	logoutUser,
	registerUser,
	requestEmailChange,
	requestPasswordReset,
	resetPassword,
	verifyEmail
} from '$lib/server/services/auth';
import { NO_REQUEST_META } from '$lib/server/services/types';
import {
	createUser,
	setupTestContext,
	TEST_PASSWORD,
	tokenFromEmail,
	type TestContext
} from './helpers';

let t: TestContext;
const meta = { ip: '198.51.100.1', userAgent: 'vitest' };

beforeAll(async () => {
	t = await setupTestContext();
});
afterAll(async () => {
	await t.close();
});

describe('registration', () => {
	it('creates the user, a session and sends a verification email', async () => {
		const result = await registerUser(
			t.services,
			{ name: 'New Person', email: 'new.person@example.com', password: 'a-long-enough-phrase' },
			meta
		);
		expect(result.user).toMatchObject({ email: 'new.person@example.com', emailVerified: false });
		expect(result.verificationEmailSent).toBe(true);
		expect(await validateSessionToken(t.services.db, result.token)).not.toBeNull();

		const stored = await findUserByEmail(t.services.db, 'new.person@example.com');
		expect(stored?.passwordHash).toMatch(/^scrypt\$/);
		expect(stored?.passwordHash).not.toContain('a-long-enough-phrase');
		expect(t.emails.at(-1)?.to).toBe('new.person@example.com');
	});

	it('rejects a duplicate email regardless of case', async () => {
		await expect(
			registerUser(
				t.services,
				{ name: 'Dup', email: 'new.person@example.com', password: 'another-long-phrase' },
				NO_REQUEST_META
			)
		).rejects.toBeInstanceOf(ConflictError);
	});

	it('enforces lower-case emails at the database level too', async () => {
		await expect(
			t.services.db
				.insert(users)
				.values({ email: 'Upper@Example.com', name: 'x', passwordHash: 'x' })
		).rejects.toThrow();
	});
});

describe('sign-in and sessions', () => {
	it('signs in with correct credentials and records the event', async () => {
		const user = await createUser(t.services, { email: 'login@example.com' });
		const result = await loginUser(
			t.services,
			{ email: 'login@example.com', password: TEST_PASSWORD },
			meta
		);
		expect(result.user.id).toBe(user.id);
		const events = await t.services.db
			.select()
			.from(auditLogs)
			.where(eq(auditLogs.actorUserId, user.id));
		expect(events.map((e) => e.action)).toContain('auth.login');
	});

	it('returns the same generic error for unknown email and wrong password', async () => {
		const attempt = (email: string, password: string) =>
			loginUser(t.services, { email, password }, meta).catch((error: unknown) => error);
		const unknown = await attempt('nobody@example.com', 'whatever-password');
		const wrong = await attempt('login@example.com', 'wrong-password-123');
		expect(unknown).toBeInstanceOf(UnauthorizedError);
		expect(wrong).toBeInstanceOf(UnauthorizedError);
		expect((unknown as Error).message).toBe('Invalid email or password.');
		expect((wrong as Error).message).toBe((unknown as Error).message);
	});

	it('stores only a hash of the session token', async () => {
		const result = await loginUser(
			t.services,
			{ email: 'login@example.com', password: TEST_PASSWORD },
			meta
		);
		const rows = await t.services.db
			.select()
			.from(sessions)
			.where(eq(sessions.userId, result.user.id));
		expect(rows.some((row) => row.id === result.token)).toBe(false);
		expect(rows.some((row) => row.id === result.session.id)).toBe(true);
	});

	it('rejects expired sessions and deletes them', async () => {
		const result = await loginUser(
			t.services,
			{ email: 'login@example.com', password: TEST_PASSWORD },
			meta
		);
		await t.services.db
			.update(sessions)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(eq(sessions.id, result.session.id));
		expect(await validateSessionToken(t.services.db, result.token)).toBeNull();
		expect(
			await t.services.db.select().from(sessions).where(eq(sessions.id, result.session.id))
		).toHaveLength(0);
	});

	it('extends sessions that are past half their lifetime (sliding expiry)', async () => {
		const result = await loginUser(
			t.services,
			{ email: 'login@example.com', password: TEST_PASSWORD },
			meta
		);
		const soon = new Date(Date.now() + 24 * 60 * 60 * 1000);
		await t.services.db
			.update(sessions)
			.set({ expiresAt: soon })
			.where(eq(sessions.id, result.session.id));
		const validated = await validateSessionToken(t.services.db, result.token);
		expect(validated?.refreshed).toBe(true);
		expect(validated!.session.expiresAt.getTime()).toBeGreaterThan(soon.getTime());
	});

	it('rejects malformed tokens without querying', async () => {
		expect(await validateSessionToken(t.services.db, 'short')).toBeNull();
		expect(await validateSessionToken(t.services.db, "' or 1=1 --")).toBeNull();
	});

	it('logs out by deleting the session', async () => {
		const result = await loginUser(
			t.services,
			{ email: 'login@example.com', password: TEST_PASSWORD },
			meta
		);
		await logoutUser(t.services, { sessionId: result.session.id, user: result.user }, meta);
		expect(await validateSessionToken(t.services.db, result.token)).toBeNull();
	});

	it('locks an account after repeated failures and unlocks on success window', async () => {
		await createUser(t.services, { email: 'target@example.com' });
		for (let i = 0; i < 10; i++) {
			await expect(
				loginUser(
					t.services,
					{ email: 'target@example.com', password: 'bad-password-xx' },
					NO_REQUEST_META
				)
			).rejects.toBeInstanceOf(UnauthorizedError);
		}
		await expect(
			loginUser(
				t.services,
				{ email: 'target@example.com', password: TEST_PASSWORD },
				NO_REQUEST_META
			)
		).rejects.toBeInstanceOf(RateLimitError);
	});
});

describe('password reset', () => {
	it('emails a single-use link, resets the password and revokes all sessions', async () => {
		const user = await createUser(t.services, { email: 'reset@example.com', verified: false });
		const oldSession = await loginUser(
			t.services,
			{ email: 'reset@example.com', password: TEST_PASSWORD },
			meta
		);

		await requestPasswordReset(t.services, 'reset@example.com', meta);
		const token = tokenFromEmail(t.emails, '/reset-password');

		const result = await resetPassword(
			t.services,
			{ token, password: 'brand-new-password-1' },
			meta
		);
		expect(result.user.id).toBe(user.id);
		expect(result.user.emailVerified).toBe(true);
		expect(await validateSessionToken(t.services.db, oldSession.token)).toBeNull();
		await expect(
			loginUser(t.services, { email: 'reset@example.com', password: TEST_PASSWORD }, meta)
		).rejects.toThrow();
		await expect(
			loginUser(t.services, { email: 'reset@example.com', password: 'brand-new-password-1' }, meta)
		).resolves.toBeTruthy();

		// The token cannot be used twice.
		await expect(
			resetPassword(t.services, { token, password: 'another-password-22' }, meta)
		).rejects.toThrow(/invalid or has expired/);
	});

	it('behaves identically for unknown emails (no enumeration) and sends nothing', async () => {
		const before = t.emails.length;
		await expect(
			requestPasswordReset(t.services, 'ghost@example.com', meta)
		).resolves.toBeUndefined();
		expect(t.emails.length).toBe(before);
	});

	it('only the latest reset link works', async () => {
		await createUser(t.services, { email: 'twice@example.com' });
		await requestPasswordReset(t.services, 'twice@example.com', NO_REQUEST_META);
		const first = tokenFromEmail(t.emails, '/reset-password');
		await requestPasswordReset(t.services, 'twice@example.com', NO_REQUEST_META);
		const second = tokenFromEmail(t.emails, '/reset-password');
		expect(first).not.toBe(second);
		await expect(
			resetPassword(t.services, { token: first, password: 'first-token-password' }, meta)
		).rejects.toThrow();
		await expect(
			resetPassword(t.services, { token: second, password: 'second-token-password' }, meta)
		).resolves.toBeTruthy();
	});
});

describe('email verification and change', () => {
	it('verifies an email with the emailed token', async () => {
		const { user } = await registerUser(
			t.services,
			{ name: 'Verify Me', email: 'verify@example.com', password: 'a-long-enough-phrase' },
			NO_REQUEST_META
		);
		const token = tokenFromEmail(t.emails, '/verify-email');
		const verified = await verifyEmail(t.services, token, meta);
		expect(verified.emailVerifiedAt).not.toBeNull();
		expect(verified.id).toBe(user.id);
	});

	it('changes the email only after confirmation and notifies the old address', async () => {
		const user = await createUser(t.services, { email: 'old@example.com' });
		await expect(
			requestEmailChange(
				t.services,
				{ userId: user.id, newEmail: 'new@example.com', password: 'wrong-password-1' },
				meta
			)
		).rejects.toBeInstanceOf(ValidationError);

		await requestEmailChange(
			t.services,
			{ userId: user.id, newEmail: 'new@example.com', password: TEST_PASSWORD },
			meta
		);
		expect((await findUserByEmail(t.services.db, 'old@example.com'))?.id).toBe(user.id);

		const token = tokenFromEmail(t.emails, '/confirm-email');
		const updated = await confirmEmailChange(t.services, token, meta);
		expect(updated.email).toBe('new@example.com');
		expect(t.emails.at(-1)?.to).toBe('old@example.com');
	});

	it('does not allow changing to an address that is taken', async () => {
		const user = await createUser(t.services);
		await createUser(t.services, { email: 'taken@example.com' });
		await expect(
			requestEmailChange(
				t.services,
				{ userId: user.id, newEmail: 'taken@example.com', password: TEST_PASSWORD },
				meta
			)
		).rejects.toBeInstanceOf(ValidationError);
	});
});

describe('password change', () => {
	it('requires the current password, rotates the session and signs out other devices', async () => {
		const user = await createUser(t.services, { email: 'changer@example.com' });
		const laptop = await loginUser(
			t.services,
			{ email: 'changer@example.com', password: TEST_PASSWORD },
			meta
		);
		const phone = await loginUser(
			t.services,
			{ email: 'changer@example.com', password: TEST_PASSWORD },
			meta
		);

		await expect(
			changePassword(
				t.services,
				{
					userId: user.id,
					currentSessionId: laptop.session.id,
					currentPassword: 'nope-nope-nope',
					newPassword: 'a-new-long-password'
				},
				meta
			)
		).rejects.toBeInstanceOf(ValidationError);

		const rotated = await changePassword(
			t.services,
			{
				userId: user.id,
				currentSessionId: laptop.session.id,
				currentPassword: TEST_PASSWORD,
				newPassword: 'a-new-long-password'
			},
			meta
		);
		expect(await validateSessionToken(t.services.db, phone.token)).toBeNull();
		expect(await validateSessionToken(t.services.db, laptop.token)).toBeNull();
		expect(await validateSessionToken(t.services.db, rotated.token)).not.toBeNull();
	});
});
