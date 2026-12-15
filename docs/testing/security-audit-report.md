# ASPRAS Phase 18 Security Audit and Hardening Report

## 1. Dependency and Supply-Chain Audit

| Ecosystem | Check Command | Findings Before Phase 18 | Remediations & Post-Fix Result |
| :--- | :--- | :--- | :--- |
| Node.js (`pnpm` prod) | `pnpm audit --prod` | Unused `bcryptjs`, `jsonwebtoken`, `@types/jsonwebtoken` listed in `apps/api/package.json` | Removed unused dependencies (`-16` packages from `pnpm-lock.yaml`); **`pnpm audit --prod` reports 0 vulnerabilities**. |
| Node.js (`pnpm` dev) | `pnpm audit` | 3 dev-only transitive advisories under `prisma > @prisma/config > effect` and `deepmerge-ts` | Dev-only build/CLI tooling; not bundled into runtime API/Web servers. |
| Python (`apps/intelligence/.venv`) | `.venv/bin/python -m pip list` | `fastapi 0.128.8`, `torch 2.8.0`, `sentence-transformers 5.1.2`, `scikit-learn 1.6.1`, `pytest 8.4.2` | Note: `pip-audit` is not installed inside `.venv`; offline Python CVE database audit unavailable without installing `pip-audit` or network access. |

## 2. Hardening Fixes Implemented in Phase 18

1. **Open-Redirect Prevention (`apps/web/src/lib/redirect-safety.ts`)**:
   - Extracted and centralized `isSafeInternalPath`, `buildLoginRedirectUrl`, and `getSafeReturnPath` used identically by Edge `middleware.ts` and `use-auth.ts`.
   - Explicitly rejects external schemes (`https://...`), protocol-relative URLs (`//evil.com`), backslash evasion (`/\evil.com`), control characters, `/api/*` targets, auth-page loops, and cross-role landing paths (`/admin` for `STAFF`, `/dashboard` for `ADMIN`).
2. **Baseline HTTP Security Headers (`apps/web/next.config.ts`)**:
   - Added baseline headers across `/(.*)`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
   - Preserved stricter `Referrer-Policy: no-referrer` and `Cache-Control: no-store, max-age=0` on `/activate-account` and `/reset-password`.
3. **CORS Exposed Export Headers (`apps/api/src/config/cors.ts`)**:
   - Added `Content-Disposition`, `X-Export-Row-Count`, and `X-Export-Truncated` to `exposedHeaders` so browser CSV exports can safely read institutional export metadata across origins without weakening `origin` allowlist checks.

## 3. Verified Security Controls (`security-and-authz.test.ts` + `security.test.mjs`)

- **5-Role Authorization Matrix Verified**: `Anonymous` -> `401` on all protected staff/admin endpoints; `Invited STAFF` & `Inactive STAFF` -> blocked from login (`401`) and session validation; `Active STAFF` -> `403` on all `/admin/*`, `/departments`, `/analytics` admin endpoints; `ADMIN` -> `403` on staff-only self-service routes where restricted.
- **Object-Level Isolation & Mass Assignment**:
  - Cross-staff qualification edit/delete rejected (`404`/`403` ownership scope).
  - Official administrator-owned fields (`staffCode`, `departmentId`, `academicRank`) sent to `PATCH /api/v1/staff/me` rejected with **`403 RESTRICTED_FIELD_UPDATE`**.
  - Publication status injection (`status: "VERIFIED"`) on creation/update rejected (`400 VALIDATION_ERROR`).
- **CSRF & Cookie Security**:
  - `POST`/`PATCH`/`DELETE` carrying session cookie without matching double-submit `X-CSRF-Token` or with cross-site `Origin`/`Sec-Fetch-Site: cross-site` rejected with **`403`**.
  - Session cookie verified as `HttpOnly`, `SameSite=Lax`, host-only (`no Domain`), opaque hashed token in PostgreSQL; no raw token ever returned in JSON bodies.
- **Input, Media & CSV Safety**:
  - Malformed UUID parameters rejected (`400`).
  - Disguised SVG payload uploaded as profile image rejected cleanly (`400`, processed only via `sharp` whitelist `image/jpeg | image/png | image/webp` in `.local-uploads` outside `public/`).
  - Helmet active (`nosniff`, `X-Powered-By` stripped); unauthorized origins blocked by CORS (`403`); CSV formula payloads (`=cmd`, `+`, `-`, `@`) neutralized.
