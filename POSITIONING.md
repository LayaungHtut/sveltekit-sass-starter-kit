# Positioning

**Audience:** the seller (for landing-page copy, listings and sales conversations). **Not shipped to buyers.** No market statistics, customer counts or testimonials are claimed here because none exist yet.

## Product and owner

**SaaSForge by YOUTHs.** SaaSForge is the product; YOUTHs (Youth Opportunities United Through Human Skills) is the organization that creates and publishes it. Use "Built by YOUTHs", "Powered by YOUTHs" or "An official YOUTHs product" for attribution; never rename the product to "YOUTHs SaaS". Naming rules, assets and where the brand appears: `docs/brand.md`.

Positioning statement: _SaaSForge by YOUTHs helps developers launch production-ready SaaS applications faster by providing authentication, organizations, permissions, APIs, testing infrastructure and professional architecture out of the box._

Owner-related claims to avoid unless documented: a registered company or legal-entity suffix, partnerships, sponsors, customers, user numbers or revenue.

## Category

A **production-oriented SvelteKit SaaS starter** for developers who want authentication, multi-tenant organizations, authorization, billing architecture, API infrastructure, tests and documentation — on their own PostgreSQL, without assembling and hardening it themselves.

Shorter: _the multi-tenant foundation for B2B SaaS on SvelteKit, with the correctness work already done and tested._

## Target buyer

- A developer or a small team (1–5 engineers) starting a **B2B or team-based** SaaS product with SvelteKit.
- Comfortable with TypeScript and SQL; wants to **own the stack** (no hosted auth or backend-as-a-service vendor).
- Values correctness and maintainability over a long feature checklist: they will read the code and extend it.
- Secondary: agencies and freelancers who build several client SaaS products and want one audited base.

**Not the target:** no-code builders, people who want a finished product to resell, teams committed to Next.js/React, or consumer apps whose main need is social login and a checkout button.

## Primary problem

Building the "boring" core of a multi-tenant SaaS correctly is slow and risky: tenant isolation on every route, roles that cannot be escalated, invitations, audit trails, API keys, billing state that cannot be spoofed, email flows, rate limits, and deployment settings that do not quietly leak data. Most of it is invisible until it goes wrong, and free starters usually cover the sign-in form, not the rules around it.

## Core promise

Start on day one with a multi-tenant SaaS core that is **implemented end to end, tested against real PostgreSQL, and documented** — so you spend your time on your product, not on re-deriving session security and tenant boundaries.

Supporting claims that the product can back up today (keep copy to these):

- Runs locally with three commands and no accounts (PGlite + local mailbox).
- Every organization-scoped route is covered by an automated guard test; tenant isolation has its own test suite.
- Unit, integration (PostgreSQL) and end-to-end tests, plus automated accessibility checks, run in CI without paid services.
- Four runtime dependencies; Stripe, Resend and Postmark are called over plain HTTP.
- Twenty-plus guides, including a walkthrough for adding your own module and an upgrade workflow.

Claims to **avoid** until they are true: "battle-tested", "used by N companies", "Stripe-verified", "WCAG compliant", "secure" without qualification, "deploy anywhere / serverless-ready".

## Differentiators

1. **Multi-tenancy as the centerpiece**, not an add-on: organization in the URL, guards in every entry point, 404 for foreign ids, row-locked role and plan-limit changes, and tests that fail when a new route forgets its guard.
2. **Own your data and stack:** plain PostgreSQL, adapter-node, no BaaS lock-in; providers behind small interfaces.
3. **Verifiable quality:** the tests, the security self-audit and the list of what has _not_ been verified ship with the product.
4. **Developer experience without accounts:** the whole app, including email flows, works offline on a laptop.
5. **Documentation written for extension:** architecture reasoning, a module walkthrough, deployment and upgrade guides.

## Objections (and the honest response)

| Objection                              | Response                                                                                                 |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| "No Google/GitHub sign-in."            | True today. State it on the page. If it is on the roadmap, give a date you can keep.                     |
| "Has billing been tested with Stripe?" | Answer exactly as it stands (see `FINAL_COMMERCIAL_READINESS.md`); fix before launch if possible.        |
| "Why pay when free starters exist?"    | Free starters cover sign-in and checkout; this covers the multi-tenant rules and proves them with tests. |
| "Can I deploy to Vercel/serverless?"   | Not out of the box (Node server + local uploads). Docker and any Node host are supported.                |
| "Who maintains it?"                    | Publish the update and support policy before selling.                                                    |
| "SvelteKit is a smaller ecosystem."    | Fair; the kit keeps dependencies minimal so there is less third-party surface to go stale.               |

## What SaaSForge is NOT

- Not a finished SaaS product or a white-label app to resell.
- Not a UI component library or a design theme pack.
- Not a backend-as-a-service, hosting platform or managed auth provider.
- Not certified secure or compliant (no SOC 2, HIPAA, GDPR certification; no independent penetration test).
- Not serverless-ready or edge-ready out of the box.
- Not internationalized, and without legal pages (terms, privacy, cookies).
- Not a replacement for reading the code: buyers are expected to understand and own it.
