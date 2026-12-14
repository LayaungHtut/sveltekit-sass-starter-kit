# Organizations

Organizations (also called workspaces or teams) are the tenant boundary. Every project, API key, invitation, subscription and audit entry belongs to exactly one organization. A user can belong to many.

Code: `src/lib/server/services/organizations.ts`, `invitations.ts`; routes under `src/routes/app/[org]/`.

## URLs and switching

Organization pages live under `/app/<slug>/…`. The slug is unique across the installation and can be changed in _Settings → General_ (old links stop working).

- `/app` opens the organization the user used most recently (`memberships.last_accessed_at`, updated at most once a minute).
- The switcher at the top of the sidebar and the command palette (Ctrl/⌘ + K) switch organizations by navigating to another slug.
- A user without any organization is sent to onboarding.

Slugs are generated from the name (`acme-labs`, then `acme-labs-2`, …). Words used by app routes (`settings`, `notifications`, `new`, …) are reserved (`RESERVED_SLUGS` in `src/lib/validation/common.ts`).

## Members and roles

The creator becomes the **owner**. See [Authorization](./authorization.md) for the permission table and the rules for changing roles. Highlights:

- There can be several owners; there is always at least one.
- Admins can manage members and admins, but not owners.
- Anyone can leave, except the last owner.
- Role changes and removals notify the affected person and are audited.
- Membership changes run in a transaction that locks the organization row (`lockOrganization`) to prevent races.

## Invitations

1. An owner or admin invites an email address with a role (admin or member). Only owners could grant ownership, and ownership is not invitable — promote a member instead.
2. An email with a link `/invite/<token>` is sent. The token is 32 random bytes; only its SHA-256 is stored. Invitations expire after 7 days.
3. If the address already has an account, they also get an in-app notification and see the invitation under _Invitations_ (for verified emails only).
4. The invitee signs in or creates an account **with the invited address** and accepts. Accepting through the emailed link also verifies their email.

Details:

- Re-inviting the same address replaces the previous invitation (new token, role and expiry).
- "Resend" issues a new token; the old link stops working.
- Pending invitations count toward the plan's member limit, so a plan cannot be exceeded by inviting many people before anyone accepts.
- If the email cannot be sent, the invitation still exists and the UI says so; "Resend" retries.
- Invitations to someone who is already a member are rejected.

## Settings, export and deletion

_Settings → General_ (owners and admins): rename, change the URL, **export** all organization data as JSON (members, invitations, projects, API key metadata, subscription and the audit log).

_Settings → General → Delete organization_ (owners only) requires typing the slug. Deletion:

- removes the organization and, through `ON DELETE CASCADE`, its memberships, invitations, projects, API keys, subscription row, notifications and audit log;
- records the deletion in the deleting owner's personal security log (which is not deleted);
- notifies the other members.

Export the data first if you may need it; there is no undo.

## Personal workspaces (organizations feature off)

With `FEATURE_ORGANIZATIONS=false`, each user works in a single workspace created during onboarding. The organization switcher, member management and invitations are hidden and their routes return 404, and creating additional organizations is refused. The tenancy model underneath is unchanged, so you can turn the feature on later without migrating data.

## Account deletion and ownership

A user cannot delete their account while they are the **only owner of an organization that has other members** — doing so would either orphan the organization or destroy other people's data. The account page explains which organizations block deletion. Organizations where the user is the only member are deleted together with the account. See [Security](./security.md#account-deletion).
