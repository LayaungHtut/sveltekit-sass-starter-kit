import { redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { assignableRoles, hasPermission } from '$lib/authz/permissions';
import { setFlash } from '$lib/server/http/flash';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireFeature, requireOrgContext } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import { getOrganizationPlan } from '$lib/server/services/billing';
import {
	createInvitation,
	listOrganizationInvitations,
	resendInvitation,
	revokeInvitation
} from '$lib/server/services/invitations';
import {
	changeMemberRole,
	countSeats,
	listMembers,
	removeMember,
	homePath
} from '$lib/server/services/organizations';
import { mediaUrl } from '$lib/utils/media';
import { changeRoleSchema, inviteMemberSchema } from '$lib/validation/organizations';
import type { Actions, PageServerLoad } from './$types';

const idSchema = z.object({ id: z.uuid('Invalid identifier.') });

export const load: PageServerLoad = async (event) => {
	requireFeature('organizations');
	const ctx = await requireOrgContext(event, 'member:read');
	const s = useServices();
	const canInvite = hasPermission(ctx.membership.role, 'member:invite');
	const [members, invitations, seats, plan] = await Promise.all([
		listMembers(s.db, ctx.organization.id),
		canInvite ? listOrganizationInvitations(s.db, ctx.organization.id) : Promise.resolve([]),
		countSeats(s.db, ctx.organization.id),
		getOrganizationPlan(s, s.db, ctx.organization.id)
	]);
	return {
		members: members.map(({ avatarKey, ...member }) => ({
			...member,
			avatarUrl: mediaUrl(avatarKey)
		})),
		invitations,
		seats: { used: seats.members + seats.pendingInvitations, limit: plan.limits.members },
		assignableRoles: assignableRoles(ctx.membership.role),
		currentUserId: ctx.user.id
	};
};

export const actions: Actions = {
	invite: async (event) => {
		requireFeature('organizations');
		const ctx = await requireOrgContext(event, 'member:invite');
		const formData = await event.request.formData();
		const parsed = parseForm(inviteMemberSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(
			() => createInvitation(useServices(), ctx, parsed.data, requestMeta(event)),
			formData
		);
		if (isFailure(result)) return result;
		return {
			invited: true,
			message: result.emailSent
				? `Invitation sent to ${parsed.data.email}.`
				: `Invitation created for ${parsed.data.email}, but the email could not be sent. Use “Resend” to try again.`
		};
	},

	resendInvitation: async (event) => {
		requireFeature('organizations');
		const ctx = await requireOrgContext(event, 'member:invite');
		const parsed = parseForm(idSchema, await event.request.formData());
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			resendInvitation(useServices(), ctx, parsed.data.id, requestMeta(event))
		);
		if (isFailure(result)) return result;
		return { message: 'Invitation sent again.' };
	},

	revokeInvitation: async (event) => {
		requireFeature('organizations');
		const ctx = await requireOrgContext(event, 'member:invite');
		const parsed = parseForm(idSchema, await event.request.formData());
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			revokeInvitation(useServices(), ctx, parsed.data.id, requestMeta(event))
		);
		if (isFailure(result)) return result;
		return { message: 'Invitation revoked.' };
	},

	changeRole: async (event) => {
		requireFeature('organizations');
		const ctx = await requireOrgContext(event, 'member:update-role');
		const parsed = parseForm(changeRoleSchema, await event.request.formData());
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			changeMemberRole(useServices(), ctx, parsed.data, requestMeta(event))
		);
		if (isFailure(result)) return result;
		return { message: 'Role updated.' };
	},

	remove: async (event) => {
		requireFeature('organizations');
		// Permission (or "is it yourself?") is decided by canRemoveMember() inside the service.
		const ctx = await requireOrgContext(event);
		const parsed = parseForm(idSchema, await event.request.formData());
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(() =>
			removeMember(useServices(), ctx, parsed.data.id, requestMeta(event))
		);
		if (isFailure(result)) return result;
		if (result.left) {
			setFlash(event.cookies, { type: 'success', message: `You left ${ctx.organization.name}.` });
			redirect(303, await homePath(useServices().db, ctx.user.id));
		}
		return { message: 'Member removed.' };
	}
};
