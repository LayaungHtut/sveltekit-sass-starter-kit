import { redirect } from '@sveltejs/kit';
import { hasPermission } from '$lib/authz/permissions';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { loadOrError, requestMeta, requireOrgContext } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import {
	deleteProject,
	getProject,
	projectCreatorName,
	projectHistory,
	setProjectArchived,
	updateProject
} from '$lib/server/services/projects';
import { updateProjectSchema } from '$lib/validation/projects';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const ctx = await requireOrgContext(event, 'project:read');
	const { db } = useServices();
	// getProject filters by organization: an id from another tenant is a 404.
	const project = await loadOrError(() => getProject(db, ctx.organization.id, event.params.id));
	const [createdBy, history] = await Promise.all([
		projectCreatorName(db, project),
		hasPermission(ctx.membership.role, 'audit:read')
			? projectHistory(db, ctx.organization.id, project.id)
			: Promise.resolve(null)
	]);
	return { project, createdBy, history };
};

export const actions: Actions = {
	update: async (event) => {
		const ctx = await requireOrgContext(event, 'project:update');
		const formData = await event.request.formData();
		const parsed = parseForm(updateProjectSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(
			() =>
				updateProject(
					useServices(),
					{ organizationId: ctx.organization.id, actor: ctx.actor },
					event.params.id,
					parsed.data,
					requestMeta(event)
				),
			formData
		);
		if (isFailure(result)) return result;
		return { message: 'Project saved.' };
	},

	archive: async (event) => {
		const ctx = await requireOrgContext(event, 'project:archive');
		const result = await runAction(() =>
			setProjectArchived(
				useServices(),
				{ organizationId: ctx.organization.id, actor: ctx.actor },
				event.params.id,
				true,
				requestMeta(event)
			)
		);
		if (isFailure(result)) return result;
		return { message: 'Project archived.' };
	},

	restore: async (event) => {
		const ctx = await requireOrgContext(event, 'project:archive');
		const result = await runAction(() =>
			setProjectArchived(
				useServices(),
				{ organizationId: ctx.organization.id, actor: ctx.actor },
				event.params.id,
				false,
				requestMeta(event)
			)
		);
		if (isFailure(result)) return result;
		return { message: 'Project restored.' };
	},

	delete: async (event) => {
		const ctx = await requireOrgContext(event, 'project:delete');
		const result = await runAction(() =>
			deleteProject(
				useServices(),
				{ organizationId: ctx.organization.id, actor: ctx.actor },
				event.params.id,
				requestMeta(event)
			)
		);
		if (isFailure(result)) return result;
		setFlash(event.cookies, { type: 'success', message: 'Project deleted.' });
		redirect(303, `/app/${ctx.organization.slug}/projects`);
	}
};
