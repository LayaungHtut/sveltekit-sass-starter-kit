import type { AppConfig } from '$lib/server/config';

/**
 * The development mailbox (/dev/mailbox) shows every email the app "sent" — including password
 * reset and sign-in links. It is served only by the Vite development server (`npm run dev`),
 * never by a built server (`node build`), whatever APP_ENV says.
 *
 * An earlier version also allowed built servers when the client address was loopback. That is
 * not a safe signal: behind a reverse proxy on the same host (nginx, Caddy, a sidecar) without
 * ADDRESS_HEADER configured, every request appears to come from 127.0.0.1.
 *
 * Tests and scripts that need the emails read the JSON files in MAILBOX_DIR directly.
 */
export function devMailboxEnabled(input: {
	/** `dev` from `$app/environment`: true only under `vite dev`. */
	viteDev: boolean;
	config: Pick<AppConfig, 'isProduction'>;
	transport: string;
}): boolean {
	return input.viteDev && !input.config.isProduction && input.transport === 'mailbox';
}
