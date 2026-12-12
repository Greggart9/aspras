# ASPRAS authentication and authorization

This document describes the Phase 05 authentication, session management, CSRF protection, password security, transactional email, and role-based access control architecture.

---

## 1. Authentication architecture

ASPRAS uses **database-backed opaque sessions** owned exclusively by Express (`apps/api`) and persisted in PostgreSQL via Prisma:

```text
Browser ──(same-origin /api/v1/* + cookies + X-CSRF-Token)──▶ Next.js (rewrite) ──▶ Express (/api/v1/auth/*) ──▶ PostgreSQL (users, sessions, account_tokens)
```

- Next.js (`apps/web`) proxies `/api/v1/:path*` to `API_INTERNAL_URL` via [next.config.ts](../apps/web/next.config.ts) so session cookies are issued same-origin without introducing duplicate authentication logic in Next.js.
- Raw session tokens are never persisted in PostgreSQL, never returned in JSON response bodies, and never stored in `localStorage` or `sessionStorage`.
- Authentication operates independently of the Python FastAPI intelligence service (`apps/intelligence`).

---

## 2. Supported roles

Uses the existing Prisma `Role` enum:

- `ADMIN`: University administrators (authorized for `/admin/*`, future staff/department/review/analytics management, and own account settings). Does not require an `AcademicStaff` profile.
- `STAFF`: Academic staff (authorized for `/dashboard/*`, future self-profile/publication/collaborator/personal-analytics features, and own account settings).
- Public visitors: Unauthenticated; public routes (`/`, `/staff`, `/staff/[id]`, `/publications`, `/publications/[id]`) remain accessible without a session.

Role is always read from the server-side `User` record associated with a validated session; client-supplied roles are rejected.

---

## 3. Account lifecycle

| Status | Can sign in? | Existing sessions valid? | Permitted transitions |
| --- | --- | --- | --- |
| `INVITED` | No | No | `INVITED → ACTIVE` via valid single-use `ACCOUNT_ACTIVATION` token; `INVITED → INACTIVE` via administrative deactivation (Phase 07) |
| `ACTIVE` | Yes | Yes (until expiry/idle/revocation) | `ACTIVE → INACTIVE` via administrative deactivation (Phase 07, revokes all sessions & unused tokens) |
| `INACTIVE` | No | Immediately revoked & denied | Never reactivated by password reset or activation; `INACTIVE → ACTIVE` (if previously activated) or `INACTIVE → INVITED` via administrative reactivation when department and faculty are active (Phase 07) |

---

## 4. Password policy

Implemented in [apps/api/src/utils/password.ts](../apps/api/src/utils/password.ts) and mirrored in [apps/web/src/features/auth/schemas.ts](../apps/web/src/features/auth/schemas.ts):

- **Length**: Minimum **15** characters, maximum **128** characters.
- **Character support**: Spaces and Unicode characters are allowed; passwords are never trimmed, normalized, or silently truncated.
- **No arbitrary composition rules**: No forced uppercase/symbol mix; password managers and clipboard paste remain fully enabled.
- **Weak-password checks**: Rejects common weak phrases, low-variety repeated characters, and exact email reuse.
- **Scope**: Enforced uniformly across admin bootstrap, account activation, password reset, and change password.

---

## 5. Password hashing strategy

Uses **Argon2id** via `argon2` (`v0.45.2`) with OWASP-aligned parameters (`type: argon2id`, `memoryCost: 19456` KiB, `timeCost: 2`, `parallelism: 1`, `hashLength: 32`). On failed sign-in for unknown or ineligible accounts, `verifyDummyPassword()` performs a real Argon2id verification against a process-local dummy hash to reduce timing side channels.

---

## 6. Session architecture & expiration

Stored in the `sessions` table ([apps/api/src/modules/auth/session.service.ts](../apps/api/src/modules/auth/session.service.ts)):

- **Token format**: 32-byte CSPRNG random hex token (64 hex chars); only its SHA-256 hash (`token_hash`, unique indexed) is stored in PostgreSQL.
- **Absolute lifetime**: `SESSION_TTL_HOURS` (default `168` hours / 7 days).
- **Inactivity timeout**: `SESSION_IDLE_TIMEOUT_HOURS` (default `24` hours). `last_activity_at` updates are throttled (at most once every 15 minutes) to avoid database writes on every request and never extend past `expires_at`.
- **Validation checks**: Format check → SHA-256 lookup → not revoked → not expired → within idle window → associated user is `ACTIVE`. Failures fail closed with HTTP `401`.
- **Cleanup**: Run `pnpm auth:cleanup` ([apps/api/scripts/cleanup-auth.ts](../apps/api/scripts/cleanup-auth.ts)) to purge expired/revoked sessions and expired/consumed account tokens without touching active sessions. Validity never depends on cleanup having run.

---

## 7. Cookie configuration

Centralized in [apps/api/src/config/session.ts](../apps/api/src/config/session.ts):

- **Session cookie**: `aspras_session` in dev/test, automatically prefixed `__Host-aspras_session` in production (`NODE_ENV=production`). Attributes: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production, host-only (no `Domain` attribute), `Expires` matching `session.expiresAt`.
- **CSRF cookie**: `aspras_csrf` (`__Host-aspras_csrf` in production). Attributes: `HttpOnly=false` (readable by same-origin JS for `X-CSRF-Token`), `SameSite=Lax`, `Path=/`, `Secure` in production.
- `clearSessionCookie` and `clearCsrfCookie` pass matching cookie options so browsers reliably delete them on logout or password change.

---

## 8. CSRF protection

Implemented in [apps/api/src/middleware/csrf.ts](../apps/api/src/middleware/csrf.ts) for all state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`):

1. Rejects Fetch Metadata `Sec-Fetch-Site: cross-site` (`403 CSRF_REJECTED`).
2. Validates `Origin` (or `Referer` origin if `Origin` absent) against trusted `APP_URL` / `CORS_ALLOWED_ORIGINS` (`403 CSRF_ORIGIN_DENIED`).
3. Enforces `Content-Type: application/json` whenever a request body is present (`415 UNSUPPORTED_MEDIA_TYPE`), with an explicit allowlist for `multipart/form-data` on `PUT /api/v1/staff/me/photo` (still enforcing origin, fetch-site, and `X-CSRF-Token` checks).
4. Whenever a session cookie is sent, validates `X-CSRF-Token` against the `aspras_csrf` cookie using `crypto.timingSafeEqual` (`403 CSRF_TOKEN_INVALID`).
5. Combines with `SameSite=Lax` cookies. [api-client.ts](../apps/web/src/services/api-client.ts) automatically reads the CSRF cookie and attaches `X-CSRF-Token` on mutations.

*Limitation*: In-browser XSS would defeat double-submit cookies, so CSP/React escaping and strict token privacy remain essential layers.

---

## 9. Rate limiting

Configured per endpoint in [apps/api/src/modules/auth/auth.routes.ts](../apps/api/src/modules/auth/auth.routes.ts) using `express-rate-limit` (returning HTTP `429 RATE_LIMITED`):

- `POST /api/v1/auth/login`: 10 requests / 15 min keyed by `IP + normalized email` (avoids penalizing an entire shared campus NAT for one account while throttling targeted attacks).
- `POST /api/v1/auth/forgot-password`: 5 requests / 15 min keyed by `IP + normalized email`.
- `POST /api/v1/auth/activate-account`, `/reset-password`, `/change-password`: 10 requests / 15 min per IP.

*Limitation*: Uses `express-rate-limit`'s default in-memory store, suitable for a single-instance MVP. Multi-instance production deployments will require a shared rate-limit store.

---

## 10. Administrator bootstrap & staff invitation workflows

- **Initial administrator**: Run `pnpm admin:create` ([apps/api/scripts/create-admin.ts](../apps/api/scripts/create-admin.ts)). Prompts interactively with hidden password entry (rejects CLI args), validates policy, refuses to promote existing `STAFF` or overwrite existing `ADMIN`, and never logs credentials.
- **Development staff invitation & Phase 07 integration**: Run `pnpm dev:invite-staff [email@example.edu]` ([apps/api/scripts/invite-dev-staff.ts](../apps/api/scripts/invite-dev-staff.ts)) in non-production environments to test `invitationService` directly. In Phase 07, `POST /api/v1/staff` and `POST /api/v1/staff/:id/invite` invoke the same `invitationService` outside database transactions, track `User.invitationStatus` (`NOT_SENT`, `ACCEPTED`, `FAILED`), `lastInvitedAt`, and `lastInvitationAcceptedAt`, and enforce a 60-second backend resend cooldown. See [academic-staff-management.md](academic-staff-management.md).

---

## 11. Authentication workflows

- **Sign in (`POST /api/v1/auth/login`)**: Normalizes email, checks `ACTIVE` status + Argon2id hash, creates session, sets `HttpOnly` session + CSRF cookies, updates `lastLoginAt`, returns sanitized `AuthUser`. Generic `401 INVALID_CREDENTIALS` prevents enumeration.
- **Current user (`GET /api/v1/auth/me`)**: Returns sanitized `AuthUser` (`id`, `email`, `role`, `status`, `displayName`, `academicStaffId`, and safe `avatarUrl` pointing to `/api/v1/staff/me/photo?v=...` when uploaded—never raw storage keys) with `Cache-Control: no-store`.
- **Logout (`POST /api/v1/auth/logout`)**: Revokes current session in PostgreSQL (idempotent), clears session and CSRF cookies; frontend clears TanStack Query cache and navigates to `/login`.
- **Account activation (`POST /api/v1/auth/activate-account`)**: Atomically claims unexpired single-use `ACCOUNT_ACTIVATION` token inside a Prisma transaction (`updateMany` with `consumedAt: null`), transitions `INVITED → ACTIVE`, sets `passwordHash` and `emailVerifiedAt`, invalidates any other outstanding activation tokens, and requires explicit sign-in.
- **Forgot password (`POST /api/v1/auth/forgot-password`)**: Always returns the same generic `200` confirmation message; generates a 30-minute `PASSWORD_RESET` token and dispatches email only for `ACTIVE` accounts.
- **Reset password (`POST /api/v1/auth/reset-password`)**: Atomically claims single-use `PASSWORD_RESET` token for an `ACTIVE` account, updates `passwordHash`, invalidates other reset tokens, and revokes **all** existing sessions for that user.
- **Change password (`POST /api/v1/auth/change-password`)**: Requires valid `authenticate` session, verifies `currentPassword` for `req.auth.user.id` only, updates `passwordHash`, revokes all sessions, clears cookies, and directs the user to sign in again.

---

## 12. Role-based authorization & protected routes

- **Backend**: [authenticate.ts](../apps/api/src/middleware/authenticate.ts) populates `req.auth` (failing closed with `401`). [authorize.ts](../apps/api/src/middleware/authorize.ts) provides `authorize("ADMIN" | "STAFF")` (`403 ACCESS_DENIED` on mismatch) and `assertSelfOrAdmin(req, ownerStaffId)` for record-level ownership in Phase 08+.
- **Frontend**:
  1. [apps/web/src/middleware.ts](../apps/web/src/middleware.ts) intercepts `/dashboard/:path*` and `/admin/:path*`, validates the session cookie against Express (`/api/v1/auth/me`) **before** Next.js renders any protected layout/page RSC payload, redirecting unauthenticated/forged/expired requests to `/login?next=...` and wrong-role requests to the user's authorized portal.
  2. [apps/web/src/lib/auth.ts](../apps/web/src/lib/auth.ts) (`requireServerRole`) runs as server-side defense-in-depth inside `force-dynamic` `(staff)/dashboard/layout.tsx` and `(admin)/admin/layout.tsx`, hydrating `AuthenticatedDashboardShell` with real user data and `onSignOut`.
  3. [apps/web/src/features/auth/hooks/use-auth.ts](../apps/web/src/features/auth/hooks/use-auth.ts) manages client auth state via TanStack Query and powers `PublicAuthAction` in `PublicNavbar`.
  4. `/activate-account` and `/reset-password` emit `Referrer-Policy: no-referrer` and `Cache-Control: no-store, max-age=0`, never display raw tokens, never persist tokens in browser storage, and strip `?token=` from browser history after consumption.

---

## 13. Email provider configuration & local development testing

Implemented in [apps/api/src/integrations/email/](../apps/api/src/integrations/email/):

- **Development (`EMAIL_PROVIDER=development`, default locally)**: `DevelopmentEmailProvider` writes captured emails as owner-only (`0600`) JSON files inside gitignored `.local-mail/` (`0700` directory). Raw links/tokens are never printed to stdout and the adapter refuses to run in `production`.
- **Production (`EMAIL_PROVIDER=resend`)**: `ResendEmailProvider` calls Resend's REST API using `RESEND_API_KEY` and `EMAIL_FROM`. Production delivery requires a verified sending domain and valid Resend credentials.

---

## 14. Environment variables & testing commands

See [apps/api/.env.example](../apps/api/.env.example) and [apps/web/.env.example](../apps/web/.env.example).

```bash
pnpm --filter @aspras/api test      # Password, auth, session, token, CSRF, authz, rate-limit & HTTP tests
pnpm --filter @aspras/api test:db   # Live PostgreSQL + session/token DB integration tests (requires TEST_DATABASE_URL)
pnpm --filter @aspras/web test      # Frontend navigation tests
pnpm admin:create                   # Interactive initial administrator bootstrap
pnpm dev:invite-staff               # Dev-only fictional staff activation email capture
pnpm auth:cleanup                   # Purge expired/revoked sessions & expired/consumed tokens
```

---

## 15. Security limitations & future production considerations

- Production deployment must terminate TLS (HTTPS) so `Secure` + `__Host-` cookies operate properly and set `TRUST_PROXY=true` only when behind a single trusted reverse proxy.
- Replace in-memory rate limiting with a shared store if scaling Express horizontally beyond one instance.
- Verify production Resend sender domain (`SPF`/`DKIM`/`DMARC`) before enabling `EMAIL_PROVIDER=resend`.
- Run live PostgreSQL migration, seed, and end-to-end browser verification once Docker Desktop/PostgreSQL and Chrome are available locally.
