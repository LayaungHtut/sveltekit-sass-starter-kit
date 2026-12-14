/** Request details recorded with security-relevant actions. */
export interface RequestMeta {
	ip: string | null;
	userAgent: string | null;
}

export const NO_REQUEST_META: RequestMeta = { ip: null, userAgent: null };

/** Who performed an action — a signed-in user, an API key, or the system itself. */
export type Actor =
	| { type: 'user'; userId: string; label: string }
	| { type: 'api_key'; apiKeyId: string; label: string }
	| { type: 'system'; label: string };

export function userActor(user: { id: string; email: string }): Actor {
	return { type: 'user', userId: user.id, label: user.email };
}

export const SYSTEM_ACTOR: Actor = { type: 'system', label: 'System' };

/** User id of the actor, when the actor is a user (used for `created_by` columns). */
export function actorUserId(actor: Actor): string | null {
	return actor.type === 'user' ? actor.userId : null;
}
