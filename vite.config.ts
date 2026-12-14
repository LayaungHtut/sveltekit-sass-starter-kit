import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * The theme bootstrap script in `src/app.html` runs before first paint so the correct light/dark
 * class is applied without a flash. Its SHA-256 is added to the Content-Security-Policy so the
 * policy can stay strict (no `unsafe-inline` for scripts). Editing the script updates the hash
 * automatically on the next dev/build start.
 */
function themeScriptHash(): `sha256-${string}` {
	const html = readFileSync('src/app.html', 'utf8');
	const match = html.match(/<script data-theme-script>([\s\S]*?)<\/script>/);
	if (!match) throw new Error('Theme script not found in src/app.html');
	return `sha256-${createHash('sha256').update(match[1]).digest('base64')}`;
}

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), '');

	return {
		plugins: [
			tailwindcss(),
			sveltekit({
				compilerOptions: {
					// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				// adapter-node runs anywhere Node runs. See docs/deployment.md for other adapters.
				adapter: adapter(),
				csp: {
					mode: 'auto',
					directives: {
						'default-src': ['self'],
						'script-src': ['self', themeScriptHash()],
						// Svelte transitions inject <style> elements, so inline styles must be allowed.
						'style-src': ['self', 'unsafe-inline'],
						'img-src': ['self', 'data:', 'blob:'],
						'font-src': ['self', 'data:'],
						'connect-src': ['self'],
						// Stripe Checkout / Billing Portal are reached via a redirect after a form POST.
						'form-action': ['self', 'https://checkout.stripe.com', 'https://billing.stripe.com'],
						'frame-ancestors': ['none'],
						'base-uri': ['self'],
						'object-src': ['none']
					}
				},
				prerender: {
					// Canonical URLs, Open Graph tags and the sitemap on prerendered marketing pages use this.
					origin: env.APP_URL || 'http://localhost:5173'
				}
			})
		],
		server: {
			// Bind to IPv4 loopback: on some systems "localhost" resolves to ::1 while IPv6 loopback
			// is unavailable. Browsers visiting http://localhost:5173 still reach this address.
			host: '127.0.0.1',
			// PGlite and uploaded files live in .data; watching it would trigger reloads on every write.
			watch: { ignored: ['**/.data/**', '**/release/**'] }
		},
		preview: { host: '127.0.0.1' },
		test: {
			expect: { requireAssertions: true },
			projects: [
				{
					extends: './vite.config.ts',
					test: {
						name: 'unit',
						environment: 'node',
						include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts'],
						// scrypt password-hashing tests are intentionally CPU-heavy under parallel load.
						testTimeout: 15_000
					}
				},
				{
					extends: './vite.config.ts',
					test: {
						name: 'integration',
						environment: 'node',
						include: ['tests/integration/**/*.test.ts'],
						// Each test file boots its own PostgreSQL (PGlite) instance and applies migrations.
						testTimeout: 60_000,
						hookTimeout: 60_000
					}
				}
			]
		}
	};
});
