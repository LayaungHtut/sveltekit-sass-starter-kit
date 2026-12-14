# Authentication

Email and password authentication with server-side sessions. The implementation is small enough to read in one sitting: `src/lib/server/auth/` (primitives) and `src/lib/server/services/auth.ts` (flows).

## Flows

| Flow                    | Route                                             | Service function                           |
| ----------------------- | ------------------------------------------------- | ------------------------------------------ |
| Sign up                 | `/register`                                       | `registerUser`                             |
| Sign in                 | `/login`                                          | `loginUser`                                |
| Sign out                | `POST /logout`                                    | `logoutUser`                               |
| Verify email            | `/verify-email/[token]`                           | `verifyEmail`, `resendVerificationEmail`   |
| Forgot / reset password | `/forgot-password`, `/reset-password/[token]`     | `requestPasswordReset`, `resetPassword`    |
| Change password         | `/app/settings/security`                          | `changePassword`                           |
| Change email            | `/app/settings/account`, `/confirm-email/[token]` | `requestEmailChange`, `confirmEmailChange` |
| Sessions                | `/app/settings/security`                          | `revokeSession`, `revokeOtherSessions`     |

## Passwords

- Hashed with **scrypt** (`node:crypto`, no native dependency) using OWASP-recommended parameters (N=2¹⁵, r=8, p=3).
- Hashes are self-describing: `scrypt$ln=15,r=8,p=3$<salt>$<hash>`. If you raise the parameters, existing hashes are upgraded transparently at the user's next sign-in (`needsRehash`).
- Passwords are Unicode-normalized (NFKC) before hashing.
- Policy (`src/lib/validation/common.ts`): 12–128 characters, not in a list of very common passwords, not a repeated character or keyboard sequence. There are no composition rules, following NIST SP 800-63B. For stronger protection, check new passwords against a breach corpus such as the Have I Been Pwned range API.

## Sessions

- A session token is 32 random bytes (base64url). The browser holds it in an `HttpOnly`, `SameSite=Lax` cookie — `__Host-session` in production, which forces `Secure`, `Path=/` and no `Domain`.
- The database stores only the **SHA-256 of the token** as the session id. A leaked database does not contain usable session tokens.
- Sessions last 30 days and slide: when less than 15 days remain, activity extends them. `last_seen_at` is updated at most every 5 minutes.
- `hooks.server.ts` validates the cookie on every request and puts `locals.user` / `locals.session` in place. Invalid or expired cookies are cleared.
- A new session is created on every sign-in (no session fixation). Changing the password rotates the current session and signs out every other device; resetting the password signs out everywhere.
- Users see their active sessions (device, IP, last activity) and can sign out any of them.

## Tokens sent by email

Verification, password-reset and email-change links carry a random token. Only its SHA-256 is stored in `auth_tokens`, together with the purpose, the target email and an expiry (reset: 1 hour; verification and email change: 24 hours).

- Tokens are **single use**: they are consumed with one `DELETE … RETURNING` statement, so two concurrent requests cannot both succeed.
- Issuing a new token of the same purpose invalidates the previous one.
- A token is void if the account's email changed after it was issued.
- Pages that receive tokens set `Referrer-Policy: no-referrer`.
- Verification and email-change confirmations happen on a **button click (POST)**, not on page load, so link scanners in mail clients cannot consume them.

## Protecting against abuse

- Sign-in is rate limited per IP (30 / 15 min) and per account (10 / 15 min). A successful sign-in resets the per-account counter. Registration and password-reset requests are rate limited too. All limits live in `RATE_LIMITS` (`src/lib/server/rate-limit/index.ts`).
- Wrong password and unknown email return the same message. When the email is unknown, the password is still checked against a dummy hash so the response time does not reveal whether the account exists.
- "Forgot password" always shows the same confirmation, whether or not the account exists.
- Registration does report "an account with this email already exists" — a deliberate usability trade-off (it is rate limited). If you need strict enumeration resistance, change `registerUser` to always show "check your email" and send a notice to the existing account instead.
- Failed sign-ins against an existing account are recorded in that user's security log.

## Email verification

New accounts can use the app right away; a banner asks them to verify. Some actions require a verified address:

- receiving notification emails,
- seeing and accepting invitations in the app (accepting via the emailed invitation link proves ownership and verifies the address).

If your product must block unverified users entirely, add a check to `src/routes/app/+layout.server.ts` **and** to the guards used by actions.

## Protecting routes

```ts
// Any signed-in user:
const user = requireUser(event); // redirects to /login?redirectTo=…

// A member of the organization in the URL, with a permission:
const ctx = await requireOrgContext(event, 'project:delete');
```

Call these in every `load`, action and endpoint that needs them — see [Authorization](./authorization.md) for why layouts are not enough.

## Adding OAuth / social sign-in

Not included in this version. The architecture has a natural place for it:

1. Add an `accounts` table (`user_id`, `provider`, `provider_account_id`, unique on the pair).
2. Use a small OAuth client library (for example Arctic) in two routes: `/login/[provider]` (redirect with `state` + PKCE stored in a short-lived cookie) and `/login/[provider]/callback` (exchange the code, fetch the profile).
3. Find or create the user (only link to an existing account when the provider says the email is verified), then call `createSession()` and `setSessionCookie()` exactly like `loginUser` does.
4. Allow `password_hash` to be null for OAuth-only users, and require a password before they can delete their account or change their email (or use re-authentication with the provider).

Test the full flow with real provider credentials before launch.

## Multi-factor authentication

Not included. A TOTP second factor fits between "password verified" and "session created" in `loginUser`: store an encrypted TOTP secret per user, return a "second factor required" state instead of a session, and create the session after the code is verified.
