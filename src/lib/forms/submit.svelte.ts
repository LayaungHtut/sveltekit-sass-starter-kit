import type { SubmitFunction } from '@sveltejs/kit';
import { toasts } from '$lib/stores/toast.svelte';

/**
 * Progressive-enhancement helper for SvelteKit forms.
 *
 *   const save = new FormAction({ success: 'Saved' });
 *   <form method="POST" use:enhance={save.enhance}> … <Button loading={save.pending}>
 *
 * Tracks the pending state (for spinners/disabled buttons), shows a toast on success (the
 * action's `message`, or the configured text) and keeps SvelteKit's default behaviour
 * (update `form`, invalidate data, follow redirects, focus management).
 */
export interface FormActionOptions {
	/** Toast text on success. Falls back to `message` returned by the action, if any. */
	success?: string;
	/** Reset the form after success (default true, like SvelteKit). */
	reset?: boolean;
	/** Called after a successful result, e.g. to close a dialog. */
	onSuccess?: () => void;
	/**
	 * Show the failure message as a toast. Use for button-only forms (archive, revoke, …) that
	 * have no inline place for errors; forms with fields show errors inline instead.
	 */
	toastErrors?: boolean;
}

export class FormAction {
	pending = $state(false);
	#options: FormActionOptions;

	constructor(options: FormActionOptions = {}) {
		this.#options = options;
	}

	enhance: SubmitFunction = () => {
		this.pending = true;
		return async ({ result, update }) => {
			try {
				await update({ reset: this.#options.reset ?? true });
				if (result.type === 'success') {
					const message =
						(result.data as { message?: unknown } | undefined)?.message ?? this.#options.success;
					if (typeof message === 'string') toasts.success(message);
					this.#options.onSuccess?.();
				} else if (result.type === 'failure' && this.#options.toastErrors) {
					const message = (result.data as { message?: unknown } | undefined)?.message;
					toasts.error(
						typeof message === 'string' ? message : 'That did not work. Please try again.'
					);
				} else if (result.type === 'error') {
					toasts.error('Something went wrong. Please try again.');
				}
			} finally {
				this.pending = false;
			}
		};
	};
}
