/**
 * Light / dark / system theme. The choice is stored in localStorage and applied as a `dark`
 * class on <html>. The inline script in src/app.html applies it before first paint; this store
 * keeps it in sync afterwards (including when the OS setting changes in "system" mode).
 */
export type Theme = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'theme';

class ThemeStore {
	current = $state<Theme>('system');
	#media: MediaQueryList | null = null;

	/** Call once in the browser. Returns a cleanup function. */
	init(): () => void {
		try {
			const saved = localStorage.getItem(STORAGE_KEY);
			if (saved === 'light' || saved === 'dark') this.current = saved;
		} catch {
			// Storage can be unavailable (privacy modes); fall back to system.
		}
		this.#media = window.matchMedia('(prefers-color-scheme: dark)');
		const onChange = () => this.#apply();
		this.#media.addEventListener('change', onChange);
		this.#apply();
		return () => this.#media?.removeEventListener('change', onChange);
	}

	set(theme: Theme): void {
		this.current = theme;
		try {
			if (theme === 'system') localStorage.removeItem(STORAGE_KEY);
			else localStorage.setItem(STORAGE_KEY, theme);
		} catch {
			// Ignore storage failures; the theme still applies for this page view.
		}
		this.#apply();
	}

	#apply(): void {
		const dark =
			this.current === 'dark' || (this.current === 'system' && Boolean(this.#media?.matches));
		document.documentElement.classList.toggle('dark', dark);
	}
}

export const theme = new ThemeStore();
