# REST API

A small, versioned JSON API under `/api/v1`, authenticated with organization API keys. The web UI does not use it (it uses form actions), so the API can evolve on its own schedule.

## Authentication

Send an API key as a bearer token:

```sh
curl https://app.example.com/api/v1/projects \
  -H "Authorization: Bearer sfk_…"
```

Keys are created by owners and admins under _Settings → API keys_. Each key belongs to one organization and has scopes. See [API keys](./api-keys.md).

## Endpoints

| Method   | Path                    | Scope            | Description                                            |
| -------- | ----------------------- | ---------------- | ------------------------------------------------------ |
| `GET`    | `/api/v1`               | —                | Discovery document (public)                            |
| `GET`    | `/api/v1/me`            | any key          | The calling key and its organization                   |
| `GET`    | `/api/v1/projects`      | `projects:read`  | List projects                                          |
| `POST`   | `/api/v1/projects`      | `projects:write` | Create a project                                       |
| `GET`    | `/api/v1/projects/{id}` | `projects:read`  | Get a project                                          |
| `PATCH`  | `/api/v1/projects/{id}` | `projects:write` | Update fields, archive or restore                      |
| `DELETE` | `/api/v1/projects/{id}` | `projects:write` | Delete a project                                       |
| `GET`    | `/api/health`           | —                | Health check (200 when the database answers, else 503) |

### List projects

`GET /api/v1/projects?page=1&pageSize=20&status=active&sort=updated&q=search`

| Parameter  | Values                             | Default   |
| ---------- | ---------------------------------- | --------- |
| `page`     | ≥ 1                                | `1`       |
| `pageSize` | 1–100                              | `20`      |
| `status`   | `active`, `archived`, `all`        | `active`  |
| `sort`     | `updated`, `created`, `name`       | `updated` |
| `q`        | text, matches name and description | —         |

```json
{
	"data": [
		{
			"id": "0b7e…",
			"name": "Public API v1",
			"description": "Stable REST API with API keys and rate limits.",
			"status": "active",
			"version": 3,
			"createdAt": "2026-09-26T07:53:43.296Z",
			"updatedAt": "2026-09-26T08:12:10.101Z",
			"archivedAt": null
		}
	],
	"meta": { "page": 1, "pageSize": 20, "total": 1, "pageCount": 1 }
}
```

### Create a project

```sh
curl -X POST https://app.example.com/api/v1/projects \
  -H "Authorization: Bearer sfk_…" \
  -H "Content-Type: application/json" \
  -d '{"name":"Data warehouse","description":"Nightly ELT"}'
```

Returns `201` with the project. Plan limits apply (`403 PLAN_LIMIT_REACHED`).

### Update, archive, restore

```json
PATCH /api/v1/projects/{id}
{ "name": "New name", "version": 3 }
{ "status": "archived" }
{ "status": "active", "description": "Back in use" }
```

- `version` is optional. When present, it is checked once for the whole request: if the project changed since you read it, the request fails with `409 CONFLICT` and **nothing** is applied (including a `status` change). Each change increments `version`.
- Archived projects are read-only; restore them (`"status": "active"`) before editing.

## Responses and errors

Successful responses have a `data` property (and `meta` for lists). Errors always look like this:

```json
{
	"error": {
		"code": "VALIDATION_FAILED",
		"message": "The request body is invalid.",
		"details": { "formErrors": [], "fieldErrors": { "name": ["Project name is required."] } },
		"requestId": "7c0e3c3e-…"
	}
}
```

| Status | `code`                             | When                                                           |
| ------ | ---------------------------------- | -------------------------------------------------------------- |
| 400    | `BAD_REQUEST`, `VALIDATION_FAILED` | Malformed JSON; invalid query parameters                       |
| 401    | `UNAUTHORIZED`                     | Missing, invalid, expired or revoked key                       |
| 403    | `FORBIDDEN`, `PLAN_LIMIT_REACHED`  | Missing scope; plan limit                                      |
| 404    | `NOT_FOUND`                        | Unknown id — including ids that belong to another organization |
| 409    | `CONFLICT`                         | Stale `version`; archived project edited                       |
| 413    | `BAD_REQUEST`                      | Body larger than 100 KB                                        |
| 415    | `UNSUPPORTED_MEDIA_TYPE`           | Body is not `application/json`                                 |
| 422    | `VALIDATION_FAILED`                | Body failed validation (unknown fields are rejected)           |
| 429    | `RATE_LIMITED`                     | Too many requests (see `Retry-After`)                          |
| 500    | `INTERNAL`                         | Bug — logged with the `requestId`; no details are exposed      |

Every response carries an `x-request-id` header; quote it when reporting problems.

## Rate limiting

Each key may make **600 requests per minute** (`RATE_LIMITS.api`). Responses include:

```text
x-ratelimit-limit: 600
x-ratelimit-remaining: 598
x-ratelimit-reset: 1790409669        (Unix time when the window resets)
```

A `429` includes `Retry-After` in seconds. Failed authentication attempts are also limited per IP (60 per minute) to slow down key guessing.

### Stores

The limiter is provider-independent (`src/lib/server/rate-limit/index.ts`):

| Store      | Use it when                             | Limitations                                                                                                                                          |
| ---------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `memory`   | Development, or a single server process | Counters are per process and reset on restart. With several instances, each allows the full limit.                                                   |
| `postgres` | Production (default)                    | One atomic upsert per request. Works across any number of instances sharing the database. Expired rows are removed by `npm run maintenance:cleanup`. |

For very high request volumes, implement the two-method `RateLimitStore` interface for Redis or a managed service and select it in `createServices()`.

## Versioning

- The version is part of the path: `/api/v1`.
- Within a version, changes are **additive only**: new endpoints, new optional parameters, new response fields. Clients must ignore unknown fields.
- Breaking changes (removing or renaming fields, changing types or semantics) go into `/api/v2`. Keep v1 running while clients migrate; both versions call the same service functions and differ only in their schemas and serializers.
- Announce deprecations with a `Deprecation` / `Sunset` header and in your changelog.

## Adding an endpoint

1. Add a scope to `src/lib/authz/api-scopes.ts` if needed.
2. Write a strict Zod schema for the body/query (`z.strictObject`) in `src/lib/validation/api.ts`.
3. Write the handler with `apiRoute()`:

```ts
// src/lib/server/api/v1/invoices.ts
export function invoicesCollection(resolveServices?: () => AppServices) {
	return {
		GET: apiRoute(
			{ scopes: ['invoices:read'] },
			async ({ services, auth }) => {
				const rows = await listInvoices(services.db, auth.organization.id);
				return ok(rows.map(serializeInvoice));
			},
			resolveServices
		)
	};
}
```

4. Export it from the route: `export const { GET } = invoicesCollection();` in `src/routes/api/v1/invoices/+server.ts`.
5. Always scope queries by `auth.organization.id`, write a serializer instead of returning rows, and pass `actor` / `meta` to services so API changes are audited as the API key.
6. Test it through the real handler: `callApi(invoicesCollection(() => t.services).GET, { path, key })` (see `tests/integration/api.test.ts`).

## CORS

The API does not send CORS headers, so browsers on other origins cannot call it with a user's key. API keys are meant for servers, scripts and CI. If you need browser access from another origin, add the headers deliberately and never expose a secret key in front-end code.
