/**
 * Feature flags.
 *
 * Each flag is read from an environment variable (`FEATURE_<NAME>` in SCREAMING_SNAKE_CASE,
 * e.g. `FEATURE_API_KEYS=false`) and falls back to `default`. Flags are evaluated on the server
 * and sent to the client through the root layout, so UI and server always agree.
 *
 * Use `requireFeature()` on the server to guard routes/actions and `features.<name>` in components
 * to hide navigation. To move to a remote flag service, replace `resolveFeatureFlags()` in
 * `src/lib/server/config/index.ts` — call sites do not change.
 */
export const FEATURE_FLAGS = {
	organizations: {
		default: true,
		description:
			'Multiple organizations per user, invitations and member management. When disabled, each user works in a single personal workspace.'
	},
	apiKeys: {
		default: true,
		description: 'Organization API keys and the /api/v1 endpoints that accept them.'
	},
	billing: {
		default: true,
		description:
			'Plans, subscription status and the billing page. Checkout additionally requires a configured billing provider.'
	},
	notifications: {
		default: true,
		description: 'In-app notifications, the notification bell and notification preferences.'
	}
} as const satisfies Record<string, { default: boolean; description: string }>;

export type FeatureFlag = keyof typeof FEATURE_FLAGS;
export type FeatureFlags = Record<FeatureFlag, boolean>;

export const FEATURE_FLAG_NAMES = Object.keys(FEATURE_FLAGS) as FeatureFlag[];

/** `apiKeys` → `FEATURE_API_KEYS` */
export function featureEnvName(flag: FeatureFlag): string {
	return `FEATURE_${flag.replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase()}`;
}
