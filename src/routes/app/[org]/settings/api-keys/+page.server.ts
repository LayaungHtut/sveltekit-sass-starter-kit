import { z } from 'zod';
import type { ApiScope } from '$lib/authz/api-scopes';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireFeature, requireOrgContext } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { createApiKey, listApiKeys, revokeApiKey } from '$lib/server/services/api-keys';
import { getOrganizationPlan } from '$lib/server/services/billing';
import { createApiKeySchema } from '$lib/validation/api-keys';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	requireFeature('apiKeys');
	const ctx = await requireOrgContext(event, 'api-key:manage');
	const s = useServices();
	const [keys, plan] = await Promise.all([
		listApiKeys(s.db, ctx.organization.id),
		getOrganizationPlan(s, s.db, ctx.organization.id)
	]);
	return { keys, limit: plan.limits.apiKeys, apiBase: `${s.config.appUrl}/api/v1` };
};

export const actions: Actions = {
	create: async (event) => {
		requireFeature('apiKeys');
		const ctx = await requireOrgContext(event, 'api-key:manage');
		const formData = await event.request.formData();
		const parsed = parseForm(createApiKeySchema, formData, { arrays: ['scopes'] });
		if (!parsed.ok) return parsed.failure;
		const { name, scopes, expiresIn } = parsed.data;
		const result = await runAction(
			() =>
				createApiKey(
					useServices(),
					ctx,
					{
						name,
						scopes: scopes as ApiScope[],
						expiresInDays: expiresIn === 'never' ? null : Number(expiresIn)
					},
					requestMeta(event)
				),
			formData
		);
		if (isFailure(result)) return result;
		// The only time the plaintext key is ever sent to the browser.
		return { created: { name: result.apiKey.name, secret: result.secret } };
	},

	revoke: async (event) => {
		requireFeature('apiKeys');
		const ctx = await requireOrgContext(event, 'api-key:manage');
		const parsed = parseForm(z.object({ id: z.uuid() }), await event.request.formData());
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			revokeApiKey(useServices(), ctx, parsed.data.id, requestMeta(event))
		);
		if (isFailure(result)) return result;
		return { message: 'API key revoked. Requests using it now fail with 401.' };
	}
};
