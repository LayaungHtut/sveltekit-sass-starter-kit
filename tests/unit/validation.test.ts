import { describe, expect, it } from 'vitest';
import {
	apiCreateProjectBody,
	apiListProjectsQuery,
	apiUpdateProjectBody
} from '$lib/validation/api';
import {
	changePasswordSchema,
	deleteAccountSchema,
	registerSchema,
	resetPasswordSchema
} from '$lib/validation/auth';
import { emailSchema, isWeakPassword, newPasswordSchema, slugSchema } from '$lib/validation/common';
import { createOrganizationSchema } from '$lib/validation/organizations';
import { listProjectsQuerySchema } from '$lib/validation/projects';

describe('email', () => {
	it('trims and lower-cases addresses', () => {
		expect(emailSchema.parse('  Avery@Example.COM ')).toBe('avery@example.com');
	});

	it('rejects invalid addresses', () => {
		expect(emailSchema.safeParse('not-an-email').success).toBe(false);
		expect(emailSchema.safeParse('').success).toBe(false);
	});
});

describe('password policy', () => {
	it('requires 12 characters', () => {
		expect(newPasswordSchema.safeParse('short-pass').success).toBe(false);
		expect(newPasswordSchema.safeParse('a-long-enough-phrase').success).toBe(true);
	});

	it('rejects common and predictable passwords', () => {
		expect(isWeakPassword('password1234')).toBe(true);
		expect(isWeakPassword('PASSWORD1234')).toBe(true);
		expect(isWeakPassword('aaaaaaaaaaaaaaa')).toBe(true);
		expect(isWeakPassword('123456789012')).toBe(true);
		expect(isWeakPassword('abcdefghijklmn')).toBe(true);
		expect(isWeakPassword('correct horse battery')).toBe(false);
	});

	it('rejects overly long passwords (hashing cost guard)', () => {
		expect(newPasswordSchema.safeParse('x'.repeat(129)).success).toBe(false);
	});

	it('requires matching confirmation on reset and change', () => {
		expect(
			resetPasswordSchema.safeParse({
				password: 'a-long-enough-phrase',
				confirmPassword: 'different-phrase!'
			}).success
		).toBe(false);
		const same = changePasswordSchema.safeParse({
			currentPassword: 'a-long-enough-phrase',
			newPassword: 'a-long-enough-phrase',
			confirmPassword: 'a-long-enough-phrase'
		});
		expect(same.success).toBe(false);
	});
});

describe('registration', () => {
	it('validates all fields', () => {
		const result = registerSchema.safeParse({ name: '', email: 'x', password: 'short' });
		expect(result.success).toBe(false);
		if (!result.success) {
			const fields = result.error.issues.map((issue) => issue.path[0]);
			expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
		}
	});
});

describe('account deletion confirmation', () => {
	it('requires the DELETE keyword and the acknowledgement checkbox', () => {
		expect(
			deleteAccountSchema.safeParse({ password: 'x', confirmation: 'delete', acknowledge: 'on' })
				.success
		).toBe(false);
		expect(deleteAccountSchema.safeParse({ password: 'x', confirmation: 'DELETE' }).success).toBe(
			false
		);
		expect(
			deleteAccountSchema.safeParse({ password: 'x', confirmation: 'DELETE', acknowledge: 'on' })
				.success
		).toBe(true);
	});
});

describe('organization slugs', () => {
	it('accepts lowercase words separated by single hyphens', () => {
		expect(slugSchema.parse('Acme-Labs')).toBe('acme-labs');
		expect(slugSchema.safeParse('acme--labs').success).toBe(false);
		expect(slugSchema.safeParse('-acme').success).toBe(false);
		expect(slugSchema.safeParse('ab').success).toBe(false);
	});

	it('rejects reserved slugs that would shadow app routes', () => {
		for (const reserved of ['settings', 'notifications', 'api', 'new']) {
			expect(slugSchema.safeParse(reserved).success).toBe(false);
		}
	});

	it('treats an empty slug as "generate one"', () => {
		expect(createOrganizationSchema.parse({ name: 'Acme', slug: '' })).toEqual({
			name: 'Acme',
			slug: undefined
		});
	});
});

describe('project list query (UI)', () => {
	it('falls back to defaults for invalid values instead of failing', () => {
		expect(listProjectsQuerySchema.parse({ page: '-4', status: 'nope', sort: 'x' })).toMatchObject({
			page: 1,
			status: 'active',
			sort: 'updated'
		});
	});
});

describe('API schemas (strict)', () => {
	it('rejects unknown body fields to prevent mass assignment', () => {
		const result = apiCreateProjectBody.safeParse({ name: 'x', organizationId: 'someone-else' });
		expect(result.success).toBe(false);
	});

	it('rejects invalid query values with an error', () => {
		expect(apiListProjectsQuery.safeParse({ status: 'nope' }).success).toBe(false);
		expect(apiListProjectsQuery.safeParse({ pageSize: '1000' }).success).toBe(false);
		expect(apiListProjectsQuery.parse({})).toMatchObject({
			page: 1,
			pageSize: 20,
			status: 'active'
		});
	});

	it('requires at least one field besides version on update', () => {
		expect(apiUpdateProjectBody.safeParse({ version: 3 }).success).toBe(false);
		expect(apiUpdateProjectBody.safeParse({ status: 'archived' }).success).toBe(true);
	});
});
