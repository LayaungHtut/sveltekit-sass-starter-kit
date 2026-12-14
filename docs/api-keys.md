# API keys

Organization API keys authenticate requests to the [REST API](./api.md). Code: `src/lib/server/services/api-keys.ts`, UI at _Settings → API keys_.

## Security model

| Property                     | Implementation                                                                                                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Unguessable**              | `sfk_` + 32 random bytes (256 bits), base64url.                                                                                                                                                         |
| **Recognizable**             | The `sfk_` prefix lets humans and secret scanners (e.g. GitHub secret scanning custom patterns) identify leaked keys.                                                                                   |
| **Not stored**               | Only the SHA-256 of the key is stored (`api_keys.key_hash`, unique). A fast hash is appropriate because the key has full entropy — unlike passwords, it cannot be brute-forced from the hash.           |
| **Shown once**               | The plaintext appears once, right after creation, with a copy button. It is never written to logs, audit metadata or exports.                                                                           |
| **Displayable**              | The first 12 characters (`sfk_AbCdEfGh`) are stored separately so people can tell keys apart.                                                                                                           |
| **Owned by an organization** | A key acts on behalf of its organization, not of the person who created it.                                                                                                                             |
| **Scoped**                   | Each key has explicit scopes (`projects:read`, `projects:write`); endpoints declare what they need.                                                                                                     |
| **Expiring**                 | 30 days, 90 days, 1 year or never. Expired keys are rejected.                                                                                                                                           |
| **Revocable**                | Revocation is immediate. Revoked keys remain listed for the record.                                                                                                                                     |
| **Audited**                  | Creation and revocation are in the audit log (with name, prefix and scopes). Changes made with a key are audited with the key as actor. Other admins get a security notification when a key is created. |
| **Limited**                  | Per-key rate limit; failed authentication is limited per IP; the number of active keys is a plan limit.                                                                                                 |

Lookup is by hash (`WHERE key_hash = sha256(presented)`), so it is a single indexed query and does not leak timing information about stored keys. `last_used_at` is updated at most once a minute per key.

## Who can manage keys

Owners and admins (`api-key:manage`). Members cannot see keys.

## What happens when…

- **…the creator leaves the organization?** The key keeps working — it belongs to the organization. The key list shows who created each key; revoke keys when their owner leaves if that is your policy.
- **…the organization is deleted?** Its keys are deleted with it.
- **…a key leaks?** Revoke it in _Settings → API keys_ and create a new one. Check the audit log for actions taken with the key's name.

## Customizing

- **Prefix** — change `API_KEY_PREFIX` and `KEY_PATTERN` in `api-keys.ts` (existing keys stop working).
- **Scopes** — add entries to `API_SCOPES` in `src/lib/authz/api-scopes.ts`; the creation form lists them automatically.
- **Expiry options** — `API_KEY_EXPIRY_OPTIONS` in `src/lib/validation/api-keys.ts`.
- **Personal access tokens** (keys that act as a user) — not included. Add a `user_id` column and resolve the user's current membership and permissions on each request, so a key can never do more than its user can.
