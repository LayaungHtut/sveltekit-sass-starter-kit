import { fail, isActionFailure, type ActionFailure } from '@sveltejs/kit';
import { z } from 'zod';
import { fieldErrorsOf, isAppError, ProviderError, type FieldErrors } from '$lib/server/errors';
import { logProviderError } from '$lib/server/logger';
import { useServices } from '$lib/server/runtime';

/**
 * Form handling for SvelteKit actions: parse `FormData` with a Zod schema, and turn failures
 * (validation or `AppError`s thrown by services) into `fail()` responses with a consistent
 * shape that `$lib/components/ui/Form*` components understand.
 */
export type FormValues = Record<string, string>;

export interface FormFailureData {
	message: string;
	errors?: FieldErrors;
	/** Submitted values (secrets removed) so forms can be refilled without JavaScript. */
	values?: FormValues;
}

const SECRET_FIELD = /password|token|confirmation|secret/i;

export function formValues(formData: FormData): FormValues {
	const values: FormValues = {};
	for (const [key, value] of formData) {
		if (typeof value === 'string' && !SECRET_FIELD.test(key) && !(key in values))
			values[key] = value;
	}
	return values;
}

function toObject(formData: FormData, arrays: string[]): Record<string, unknown> {
	const result: Record<string, unknown> = {};
	for (const key of new Set(formData.keys())) {
		const all = formData.getAll(key);
		result[key] = arrays.includes(key) ? all.filter((value) => typeof value === 'string') : all[0];
	}
	for (const key of arrays) result[key] ??= [];
	return result;
}

export type ParseResult<T> =
	{ ok: true; data: T } | { ok: false; failure: ActionFailure<FormFailureData> };

export function parseForm<S extends z.ZodType>(
	schema: S,
	formData: FormData,
	options: { arrays?: string[] } = {}
): ParseResult<z.output<S>> {
	const result = schema.safeParse(toObject(formData, options.arrays ?? []));
	if (result.success) return { ok: true, data: result.data };

	const flattened = z.flattenError(result.error);
	return {
		ok: false,
		failure: fail(400, {
			message: flattened.formErrors[0] ?? 'Please correct the highlighted fields.',
			errors: flattened.fieldErrors as FieldErrors,
			values: formValues(formData)
		})
	};
}

/**
 * Runs a service call inside an action. `AppError`s (validation, permission, plan limits,
 * provider failures…) become `fail()` responses; `redirect()` and unexpected errors propagate.
 */
export async function runAction<T>(
	fn: () => Promise<T>,
	formData?: FormData
): Promise<T | ActionFailure<FormFailureData>> {
	try {
		return await fn();
	} catch (error) {
		if (!isAppError(error)) throw error;
		if (error instanceof ProviderError) {
			try {
				logProviderError(useServices().logger, error);
			} catch {
				// Logging must never turn a handled failure into a crash.
			}
		}
		return fail(error.status, {
			message: error.message,
			errors: fieldErrorsOf(error),
			values: formData ? formValues(formData) : undefined
		});
	}
}

/** Type guard that narrows `runAction()` results (SvelteKit's `isActionFailure` is untyped). */
export function isFailure<T>(
	result: T | ActionFailure<FormFailureData>
): result is ActionFailure<FormFailureData> {
	return isActionFailure(result);
}
