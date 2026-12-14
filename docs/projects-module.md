# The Projects module

Projects are the example feature: a small, complete, tenant-scoped resource that shows every layer you will need for your own product. Copy it when you add "invoices", "documents", "monitors" or whatever your SaaS is about.

## The layers

| Layer      | File                                                                                          | What to copy                                                                                                                       |
| ---------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Schema     | `src/lib/server/db/schema/projects.ts`                                                        | `organization_id` FK with cascade, indexes starting with `organization_id`, `CHECK` for the status, `version` for concurrency      |
| Validation | `src/lib/validation/projects.ts`, `api.ts`                                                    | One schema per operation; lenient query parsing for the UI, strict for the API                                                     |
| Service    | `src/lib/server/services/projects.ts`                                                         | Every function takes `organizationId`; writes run in a transaction with their audit entry; plan limits under the organization lock |
| UI routes  | `src/routes/app/[org]/projects/`                                                              | Guard in every load and action; `parseForm` + `runAction`; URL-driven filters                                                      |
| API        | `src/lib/server/api/v1/projects.ts`                                                           | `apiRoute({ scopes, query, body })`; explicit serializer                                                                           |
| Tests      | `tests/integration/projects.test.ts`, `tenant-isolation.test.ts`, `tests/e2e/projects.e2e.ts` | Lifecycle, limits, concurrency, isolation, UI flow                                                                                 |

## Walkthrough: adding "Invoices"

### 1. Schema

```ts
// src/lib/server/db/schema/invoices.ts
export const invoices = pgTable(
	'invoices',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		number: text('number').notNull(),
		amountCents: integer('amount_cents').notNull(),
		...timestamps
	},
	(t) => [
		index('invoices_org_created_idx').on(t.organizationId, t.createdAt),
		unique('invoices_org_number_unique').on(t.organizationId, t.number) // unique per tenant
	]
);
```

Export it from `schema/index.ts`, then `npm run db:generate -- --name invoices` and `npm run db:migrate`.

### 2. Permissions and audit actions

- Add `invoice:read`, `invoice:create`, … to `src/lib/authz/permissions.ts`.
- Add `'invoice.created': 'Invoice created'` to `src/lib/config/audit.ts`.
- If invoices are limited per plan, add `invoices` to `PlanLimits` in `src/lib/config/plans.ts`.

### 3. Validation

```ts
// src/lib/validation/invoices.ts
export const createInvoiceSchema = z.object({
	number: requiredText('Invoice number', { max: 40 }),
	amountCents: z.coerce.number().int().min(0)
});
```

### 4. Service

```ts
// src/lib/server/services/invoices.ts
export async function createInvoice(
	s: AppServices,
	scope: { organizationId: string; actor: Actor },
	input: CreateInvoice,
	meta: RequestMeta
) {
	return s.db.transaction(async (tx) => {
		const [invoice] = await tx
			.insert(invoices)
			.values({ ...input, organizationId: scope.organizationId })
			.returning();
		await recordAudit(tx, {
			organizationId: scope.organizationId,
			actor: scope.actor,
			action: 'invoice.created',
			resource: { type: 'invoice', id: invoice.id },
			metadata: { number: invoice.number },
			meta
		});
		return invoice;
	});
}

export async function getInvoice(db: Database, organizationId: string, id: string) {
	const [invoice] = await db
		.select()
		.from(invoices)
		.where(and(eq(invoices.id, id), eq(invoices.organizationId, organizationId))); // ← always both
	if (!invoice) throw new NotFoundError('Invoice not found.');
	return invoice;
}
```

Rules of thumb:

- `organizationId` comes from the guard (`ctx.organization.id`) or the API key (`auth.organization.id`) — **never** from the request body or query string.
- Filter by `organization_id` in every query, including updates and deletes.
- Throw `AppError`s with user-facing messages; let unexpected errors propagate.
- Unique constraint violations: catch with `isUniqueViolation(error)` and turn them into a `ValidationError` for the relevant field.

### 5. Routes

```ts
// src/routes/app/[org]/invoices/+page.server.ts
export const load: PageServerLoad = async (event) => {
	const ctx = await requireOrgContext(event, 'invoice:read');
	return { invoices: await listInvoices(useServices().db, ctx.organization.id) };
};

export const actions: Actions = {
	create: async (event) => {
		const ctx = await requireOrgContext(event, 'invoice:create');
		const formData = await event.request.formData();
		const parsed = parseForm(createInvoiceSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(
			() =>
				createInvoice(
					useServices(),
					{ organizationId: ctx.organization.id, actor: ctx.actor },
					parsed.data,
					requestMeta(event)
				),
			formData
		);
		if (isFailure(result)) return result;
		return { message: `Invoice ${result.number} created.` };
	}
};
```

In the page, use `FormAction` from `$lib/forms/submit.svelte` for pending state and toasts, `TextField`/`FormField` for accessible fields, and `FormMessage` for form-level errors. Add a navigation entry in `src/lib/components/app/navigation.ts`.

### 6. API (optional)

Add an API scope in `src/lib/authz/api-scopes.ts`, write handlers with `apiRoute()` in `src/lib/server/api/v1/invoices.ts` (use a serializer function, never return database rows directly), and export them from `src/routes/api/v1/invoices/+server.ts`. See [API](./api.md).

### 7. Tests

- Add your resource to `tests/integration/tenant-isolation.test.ts`: create a record in organization B and assert every operation from organization A returns `NotFoundError` and leaves it unchanged.
- Test business rules in a new integration test with `setupTestContext()`.
- Add a Playwright test for the main UI flow.

## Features of the example worth reusing

- **URL-driven list state** — search, status tabs, sort and page live in the query string, so views are shareable, the back button works, and the list works without JavaScript. Search updates as you type (debounced `goto` with `keepFocus`).
- **Optimistic concurrency** — the edit form carries a hidden `version`; a stale save shows "Someone else saved changes" with a button to load the latest version.
- **Archive vs delete** — members can archive (reversible, frees a plan slot); only admins can delete (irreversible, confirmed in a dialog). Archived projects are read-only, enforced in the service so the API follows the same rule.
- **History** — admins see the project's audit entries on its page.
- **Notifications** — the creator is notified when a teammate archives or deletes their project.
