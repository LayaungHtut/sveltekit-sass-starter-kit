import type { Locale } from '$lib/i18n';
import type { Session, SessionUser } from '$lib/server/auth/sessions';
import type { OrgContext } from '$lib/server/services/organizations';

// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
	namespace App {
		interface Error {
			message: string;
			/** Correlates what the user sees with server logs. */
			requestId?: string;
		}
		interface Locals {
			requestId: string;
			locale: Locale;
			user: SessionUser | null;
			session: Session | null;
			/** Per-request cache used by `requireOrgContext()`. */
			orgContexts?: Map<string, Promise<OrgContext | null>>;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
