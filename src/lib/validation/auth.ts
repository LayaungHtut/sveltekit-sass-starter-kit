import { z } from 'zod';
import {
	checkboxSchema,
	currentPasswordSchema,
	emailSchema,
	newPasswordSchema,
	personNameSchema
} from './common';

export const registerSchema = z.object({
	name: personNameSchema,
	email: emailSchema,
	password: newPasswordSchema
});

export const loginSchema = z.object({
	email: emailSchema,
	password: currentPasswordSchema
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
	.object({
		password: newPasswordSchema,
		confirmPassword: z.string({ error: 'Confirm your new password.' })
	})
	.refine((data) => data.password === data.confirmPassword, {
		error: 'Passwords do not match.',
		path: ['confirmPassword']
	});

export const changePasswordSchema = z
	.object({
		currentPassword: currentPasswordSchema,
		newPassword: newPasswordSchema,
		confirmPassword: z.string({ error: 'Confirm your new password.' })
	})
	.refine((data) => data.newPassword === data.confirmPassword, {
		error: 'Passwords do not match.',
		path: ['confirmPassword']
	})
	.refine((data) => data.newPassword !== data.currentPassword, {
		error: 'Choose a password different from your current one.',
		path: ['newPassword']
	});

export const changeEmailSchema = z.object({
	newEmail: emailSchema,
	password: currentPasswordSchema
});

export const profileSchema = z.object({ name: personNameSchema });

export const deleteAccountSchema = z.object({
	password: currentPasswordSchema,
	confirmation: z.literal('DELETE', { error: 'Type DELETE to confirm.' }),
	acknowledge: checkboxSchema.refine((value) => value, {
		error: 'Confirm that you understand this cannot be undone.'
	})
});
