/**
 * Plans and entitlements.
 *
 * These are *example* plans for the product you build on SaaSForge — rename them, change the
 * limits, add plans. Prices are intentionally not hard-coded here: the amount a customer pays is
 * defined in your billing provider (e.g. a Stripe Price), and mapped to a plan with an
 * environment variable (`STRIPE_PRICE_<PLAN_ID>`). See docs/billing.md.
 *
 * `null` means "unlimited".
 */
export interface PlanLimits {
	/** Active (non-archived) projects per organization. */
	projects: number | null;
	/** Members plus pending invitations per organization. */
	members: number | null;
	/** Active API keys per organization. */
	apiKeys: number | null;
}

export interface Plan {
	id: string;
	name: string;
	description: string;
	/** Paid plans are purchased through the billing provider; free plans need no subscription. */
	paid: boolean;
	limits: PlanLimits;
	highlights: string[];
}

export const PLANS = {
	free: {
		id: 'free',
		name: 'Free',
		description: 'For trying things out and small side projects.',
		paid: false,
		limits: { projects: 3, members: 3, apiKeys: 1 },
		highlights: ['3 active projects', 'Up to 3 members', '1 API key']
	},
	pro: {
		id: 'pro',
		name: 'Pro',
		description: 'For teams running real workloads.',
		paid: true,
		limits: { projects: 100, members: 50, apiKeys: 20 },
		highlights: ['100 active projects', 'Up to 50 members', '20 API keys']
	}
} as const satisfies Record<string, Plan>;

export type PlanId = keyof typeof PLANS;

export const PLAN_IDS = Object.keys(PLANS) as PlanId[];
export const DEFAULT_PLAN_ID: PlanId = 'free';
export const PAID_PLAN_IDS = PLAN_IDS.filter((id) => PLANS[id].paid);

export function isPlanId(value: string): value is PlanId {
	return Object.hasOwn(PLANS, value);
}

export function getPlan(id: string | null | undefined): Plan {
	return id && isPlanId(id) ? PLANS[id] : PLANS[DEFAULT_PLAN_ID];
}
