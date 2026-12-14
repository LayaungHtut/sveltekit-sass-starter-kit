import { ROLE_RANK, type Role } from './roles';

/**
 * Permission map. Server code checks permissions (never role names) so that changing what a
 * role may do is a one-line edit here. See docs/authorization.md.
 */
export const PERMISSIONS = [
	'organization:read',
	'organization:update',
	'organization:delete',
	'organization:export',
	'member:read',
	'member:invite',
	'member:update-role',
	'member:remove',
	'project:read',
	'project:create',
	'project:update',
	'project:archive',
	'project:delete',
	'api-key:manage',
	'audit:read',
	'billing:read',
	'billing:manage'
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const MEMBER: readonly Permission[] = [
	'organization:read',
	'member:read',
	'project:read',
	'project:create',
	'project:update',
	'project:archive',
	'billing:read'
];

const ADMIN: readonly Permission[] = [
	...MEMBER,
	'organization:update',
	'organization:export',
	'member:invite',
	'member:update-role',
	'member:remove',
	'project:delete',
	'api-key:manage',
	'audit:read'
];

const OWNER: readonly Permission[] = [...ADMIN, 'organization:delete', 'billing:manage'];

const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
	owner: new Set(OWNER),
	admin: new Set(ADMIN),
	member: new Set(MEMBER)
};

export function hasPermission(role: Role, permission: Permission): boolean {
	return ROLE_PERMISSIONS[role].has(permission);
}

export function permissionsFor(role: Role): Permission[] {
	return [...ROLE_PERMISSIONS[role]];
}

export type RuleResult = { allowed: true } | { allowed: false; reason: string };

const allow: RuleResult = { allowed: true };
const deny = (reason: string): RuleResult => ({ allowed: false, reason });

/** Roles an actor may assign to others. Only owners can create owners. */
export function assignableRoles(actorRole: Role): Role[] {
	if (!hasPermission(actorRole, 'member:update-role')) return [];
	return actorRole === 'owner' ? ['owner', 'admin', 'member'] : ['admin', 'member'];
}

export interface RoleChangeInput {
	actorRole: Role;
	targetRole: Role;
	newRole: Role;
	isSelf: boolean;
	/** Number of owners currently in the organization. */
	ownerCount: number;
}

export function canChangeRole({
	actorRole,
	targetRole,
	newRole,
	isSelf,
	ownerCount
}: RoleChangeInput): RuleResult {
	if (targetRole === newRole) return deny('The member already has this role.');
	if (!hasPermission(actorRole, 'member:update-role')) {
		return deny('You do not have permission to change roles.');
	}
	if (ROLE_RANK[targetRole] > ROLE_RANK[actorRole]) {
		return deny('You cannot change the role of someone with a higher role than yours.');
	}
	if (!assignableRoles(actorRole).includes(newRole)) {
		return deny(`Only owners can assign the ${newRole} role.`);
	}
	if (targetRole === 'owner' && newRole !== 'owner' && ownerCount <= 1) {
		return deny(
			'An organization must always have at least one owner. Promote another owner first.'
		);
	}
	if (isSelf && ROLE_RANK[newRole] > ROLE_RANK[actorRole]) {
		return deny('You cannot promote yourself.');
	}
	return allow;
}

export interface RemoveMemberInput {
	actorRole: Role;
	targetRole: Role;
	isSelf: boolean;
	ownerCount: number;
}

export function canRemoveMember({
	actorRole,
	targetRole,
	isSelf,
	ownerCount
}: RemoveMemberInput): RuleResult {
	if (targetRole === 'owner' && ownerCount <= 1) {
		return deny(
			isSelf
				? 'You are the only owner. Transfer ownership or delete the organization instead.'
				: 'The last owner cannot be removed.'
		);
	}
	// Anyone may leave an organization (subject to the last-owner rule above).
	if (isSelf) return allow;
	if (!hasPermission(actorRole, 'member:remove')) {
		return deny('You do not have permission to remove members.');
	}
	if (ROLE_RANK[targetRole] > ROLE_RANK[actorRole]) {
		return deny('You cannot remove someone with a higher role than yours.');
	}
	return allow;
}
