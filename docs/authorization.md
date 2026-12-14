# Authorization

Two questions are answered on every request that touches organization data:

1. **Tenant** — is this user a member of the organization in the URL? (`requireOrgContext`)
2. **Permission** — may their role do this? (`hasPermission`)

API keys answer the same questions differently: the key belongs to exactly one organization, and carries scopes. See [API keys](./api-keys.md).

## Roles and permissions

Roles are defined in `src/lib/authz/roles.ts`; what they may do in `src/lib/authz/permissions.ts`:

| Permission            | Member | Admin | Owner |
| --------------------- | :----: | :---: | :---: |
| `organization:read`   |   ✓    |   ✓   |   ✓   |
| `organization:update` |        |   ✓   |   ✓   |
| `organization:export` |        |   ✓   |   ✓   |
| `organization:delete` |        |       |   ✓   |
| `member:read`         |   ✓    |   ✓   |   ✓   |
| `member:invite`       |        |   ✓   |   ✓   |
| `member:update-role`  |        |   ✓   |   ✓   |
| `member:remove`       |        |   ✓   |   ✓   |
| `project:read`        |   ✓    |   ✓   |   ✓   |
| `project:create`      |   ✓    |   ✓   |   ✓   |
| `project:update`      |   ✓    |   ✓   |   ✓   |
| `project:archive`     |   ✓    |   ✓   |   ✓   |
| `project:delete`      |        |   ✓   |   ✓   |
| `api-key:manage`      |        |   ✓   |   ✓   |
| `audit:read`          |        |   ✓   |   ✓   |
| `billing:read`        |   ✓    |   ✓   |   ✓   |
| `billing:manage`      |        |       |   ✓   |

Code always checks **permissions**, never role names. To let members delete projects, add `'project:delete'` to the `MEMBER` list — nothing else changes.

### Rules that depend on who is involved

Some decisions need more than a permission; they live next to the map as pure, unit-tested functions:

- `canChangeRole` — admins cannot touch owners or create owners; nobody can promote themselves; the **last owner can never be demoted**.
- `canRemoveMember` — anyone may leave; removing others needs `member:remove` and a role at least as high as the target's; the last owner cannot leave or be removed.
- `assignableRoles` — only owners can grant the owner role.

The UI uses the same functions to decide which controls to show; the services call them again inside a transaction that locks the organization row, so two owners demoting each other at the same moment cannot leave the organization without an owner.

## Guards

`src/lib/server/http/guards.ts`:

```ts
requireUser(event); // signed in, or redirect to /login
requireOrgContext(event); // member of params.org, or 404
requireOrgContext(event, 'audit:read'); // …and has the permission, or 403
requireFeature('apiKeys'); // feature flag on, or 404
```

`requireOrgContext` resolves the organization **and** the membership in one query:

```sql
select … from organizations
join memberships on memberships.organization_id = organizations.id
                and memberships.user_id = $currentUser
where organizations.slug = $slugFromUrl
```

A non-member gets **404, not 403**, so the existence of an organization slug cannot be probed.

### Why every entry point calls a guard

In SvelteKit:

- **Form actions** run without running any `load` function — including layout loads.
- `+server.ts` endpoints do not run layout loads either.
- Page and layout loads run **in parallel**; a page load does not wait for its layout's checks unless it calls `await parent()`.

So a check in `src/routes/app/[org]/+layout.server.ts` alone protects nothing. SaaSForge calls a guard at the top of every load, action and endpoint:

```ts
export const actions = {
	delete: async (event) => {
		const ctx = await requireOrgContext(event, 'project:delete'); // ← here, not only in the layout
		…
	}
};
```

The org context is cached per request (`locals.orgContexts`), so calling it in the layout, the page and the action costs one query.

## Tenant isolation

Every tenant-owned table has an `organization_id`, and every service function that reads or writes it takes the organization id **from the guard**, never from user input:

```ts
const [project] = await db
	.select()
	.from(projects)
	.where(and(eq(projects.id, projectId), eq(projects.organizationId, organizationId)));
```

An id that belongs to another organization therefore behaves exactly like an id that does not exist (404). The API does the same with the key's organization. Request bodies are validated with strict schemas, so a client cannot smuggle in an `organizationId`.

`tests/integration/tenant-isolation.test.ts` checks this for projects, members, invitations, API keys, audit logs, notifications, search and every `/api/v1/projects` method, using real ids from a second organization.

**When you add a tenant-owned table, copy this pattern** and add your resource to that test file.

## Adding a permission

1. Add it to `PERMISSIONS` and to the role lists in `src/lib/authz/permissions.ts`.
2. Check it at the entry point: `requireOrgContext(event, 'invoice:send')`.
3. Hide the control in the UI: `hasPermission(data.role, 'invoice:send')`.
4. Add a line to `tests/unit/permissions.test.ts`.

## Adding a role

1. Add it to `ROLES` in `src/lib/authz/roles.ts` with a rank, label and description.
2. Give it a permission list in `permissions.ts`.
3. Update the `memberships_role_check` (and, if invitable, `invitations_role_check`) constraints in the schema and run `npm run db:generate` to create a migration.
