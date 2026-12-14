import { describe, expect, it } from 'vitest';
import {
	assignableRoles,
	canChangeRole,
	canRemoveMember,
	hasPermission,
	PERMISSIONS,
	permissionsFor
} from '$lib/authz/permissions';
import { ROLES } from '$lib/authz/roles';

describe('permission map', () => {
	it('gives owners every permission', () => {
		for (const permission of PERMISSIONS) expect(hasPermission('owner', permission)).toBe(true);
	});

	it('keeps destructive organization permissions with owners', () => {
		expect(hasPermission('admin', 'organization:delete')).toBe(false);
		expect(hasPermission('admin', 'billing:manage')).toBe(false);
		expect(hasPermission('owner', 'organization:delete')).toBe(true);
	});

	it('lets members work on projects but not administer the organization', () => {
		expect(hasPermission('member', 'project:create')).toBe(true);
		expect(hasPermission('member', 'project:update')).toBe(true);
		expect(hasPermission('member', 'project:delete')).toBe(false);
		expect(hasPermission('member', 'member:invite')).toBe(false);
		expect(hasPermission('member', 'audit:read')).toBe(false);
		expect(hasPermission('member', 'api-key:manage')).toBe(false);
	});

	it('is hierarchical: every lower-role permission is also granted to higher roles', () => {
		expect(permissionsFor('member').every((p) => hasPermission('admin', p))).toBe(true);
		expect(permissionsFor('admin').every((p) => hasPermission('owner', p))).toBe(true);
	});
});

describe('assignableRoles', () => {
	it('only lets owners create owners', () => {
		expect(assignableRoles('owner')).toContain('owner');
		expect(assignableRoles('admin')).not.toContain('owner');
		expect(assignableRoles('member')).toEqual([]);
	});
});

describe('canChangeRole', () => {
	const base = { isSelf: false, ownerCount: 2 };

	it('allows an owner to promote a member to owner', () => {
		expect(
			canChangeRole({ ...base, actorRole: 'owner', targetRole: 'member', newRole: 'owner' }).allowed
		).toBe(true);
	});

	it('prevents admins from touching owners or creating owners', () => {
		expect(
			canChangeRole({ ...base, actorRole: 'admin', targetRole: 'owner', newRole: 'admin' }).allowed
		).toBe(false);
		expect(
			canChangeRole({ ...base, actorRole: 'admin', targetRole: 'member', newRole: 'owner' }).allowed
		).toBe(false);
		expect(
			canChangeRole({ ...base, actorRole: 'admin', targetRole: 'member', newRole: 'admin' }).allowed
		).toBe(true);
	});

	it('prevents members from changing any role', () => {
		for (const targetRole of ROLES) {
			expect(
				canChangeRole({ ...base, actorRole: 'member', targetRole, newRole: 'member' }).allowed
			).toBe(false);
		}
	});

	it('never demotes the last owner', () => {
		const result = canChangeRole({
			actorRole: 'owner',
			targetRole: 'owner',
			newRole: 'admin',
			isSelf: true,
			ownerCount: 1
		});
		expect(result.allowed).toBe(false);
		expect(
			canChangeRole({
				actorRole: 'owner',
				targetRole: 'owner',
				newRole: 'admin',
				isSelf: true,
				ownerCount: 2
			}).allowed
		).toBe(true);
	});

	it('rejects no-op changes', () => {
		expect(
			canChangeRole({ ...base, actorRole: 'owner', targetRole: 'admin', newRole: 'admin' }).allowed
		).toBe(false);
	});
});

describe('canRemoveMember', () => {
	it('lets anyone leave, except the last owner', () => {
		expect(
			canRemoveMember({ actorRole: 'member', targetRole: 'member', isSelf: true, ownerCount: 1 })
				.allowed
		).toBe(true);
		expect(
			canRemoveMember({ actorRole: 'owner', targetRole: 'owner', isSelf: true, ownerCount: 1 })
				.allowed
		).toBe(false);
		expect(
			canRemoveMember({ actorRole: 'owner', targetRole: 'owner', isSelf: true, ownerCount: 2 })
				.allowed
		).toBe(true);
	});

	it('requires the remove permission and a role at least as high as the target', () => {
		expect(
			canRemoveMember({ actorRole: 'member', targetRole: 'member', isSelf: false, ownerCount: 1 })
				.allowed
		).toBe(false);
		expect(
			canRemoveMember({ actorRole: 'admin', targetRole: 'owner', isSelf: false, ownerCount: 2 })
				.allowed
		).toBe(false);
		expect(
			canRemoveMember({ actorRole: 'admin', targetRole: 'admin', isSelf: false, ownerCount: 1 })
				.allowed
		).toBe(true);
	});
});
