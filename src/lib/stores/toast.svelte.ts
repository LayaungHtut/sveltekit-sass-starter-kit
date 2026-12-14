import { untrack } from 'svelte';

/**
 * Toast notifications. Only ever called from the browser (event handlers, form callbacks,
 * effects) — never during server rendering — so the module-level state cannot leak between
 * requests.
 */
export type ToastType = 'success' | 'error' | 'info';

export interface Toast {
	id: number;
	type: ToastType;
	message: string;
}

const DEFAULT_DURATION_MS = 5000;

class ToastStore {
	items = $state<Toast[]>([]);
	#nextId = 1;

	show(type: ToastType, message: string, duration = DEFAULT_DURATION_MS): void {
		const id = this.#nextId++;
		// Untracked: showing a toast from inside an effect must not make that effect depend on
		// the toast list (it would re-run itself forever).
		untrack(() => this.items.push({ id, type, message }));
		// Errors stay a little longer so they can be read.
		setTimeout(() => this.dismiss(id), type === 'error' ? duration * 1.6 : duration);
	}

	success(message: string) {
		this.show('success', message);
	}

	error(message: string) {
		this.show('error', message);
	}

	info(message: string) {
		this.show('info', message);
	}

	dismiss(id: number): void {
		untrack(() => {
			this.items = this.items.filter((toast) => toast.id !== id);
		});
	}
}

export const toasts = new ToastStore();
