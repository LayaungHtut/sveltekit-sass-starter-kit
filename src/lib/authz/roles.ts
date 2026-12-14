/**
 * Organization roles. Shared by server and client (the UI hides actions a role cannot perform,
 * the server enforces them). To add a role, extend `ROLES`, give it a rank and permissions in
 * `permissions.ts`, and add it to the `memberships_role_check` constraint with a migration.
 */
export const ROLES = ['owner', 'admin', 'member'] as const;
export type Role = (typeof ROLES)[number];

/** Roles that can be granted through an invitation. Ownership is granted by an existing owner. */
export const INVITABLE_ROLES = ['admin', 'member'] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

export const ROLE_RANK: Record<Role, number> = { owner: 3, admin: 2, member: 1 };

export const ROLE_LABELS: Record<Role, string> = {
	owner: 'Owner',
	admin: 'Admin',
	member: 'Member'
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
	owner: 'Full control, including billing, ownership and deleting the organization.',
	admin: 'Manage members, API keys, settings and the audit log.',
	member: 'Create and work on projects.'
};

export function isRole(value: unknown): value is Role {
	return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}
