# ASPRAS Manual Setup Checklist (Pre-Phase 19)

Complete the actions below in order. **Never paste real secrets or passwords into chat** — enter credentials directly into your hosting providers' secret dashboards (or gitignored local `.env` files).

---

## Step 1 — Repository & Secrets Preparation (Local Terminal, `$0`)
1. Confirm GitHub access to `Greggart9/aspras` and ensure no personal `.env` files are staged (`git status`).
2. Generate two fresh 256-bit random secrets locally (for production Express ↔ FastAPI auth and optional staging):
   ```bash
   openssl rand -hex 32
   ```
   Save the generated string temporarily in a password manager; you will paste the **exact same value** into both Express (`INTELLIGENCE_INTERNAL_SECRET`) and Python FastAPI (`INTELLIGENCE_INTERNAL_SECRET`).

## Step 2 — Managed PostgreSQL + `pgvector` Setup (Neon, `$0/mo`)
1. Create a free account at [console.neon.tech](https://console.neon.tech).
2. Create a new project (`aspras-prod`) running **PostgreSQL 16** in a region close to your backend host (e.g., Frankfurt/EU or Virginia/US).
3. Open **SQL Editor** in Neon and run:
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   SELECT extname, extversion FROM pg_extension WHERE extname = 'vector';
   ```
4. Copy the **Pooled** and **Direct** PostgreSQL connection strings from **Connection Details** (keep `?sslmode=require`).

## Step 3 — Domain & Email Verification (Resend, `$0/mo` + Optional `~$10–$12/yr` Domain)
1. *(Skip only if testing single-recipient sandbox emails exclusively to your own address)*: Register or pick a domain you control (e.g., via Cloudflare Registrar / Namecheap).
2. Sign up at [resend.com](https://resend.com) and verify your account email.
3. Go to **Domains -> Add Domain** -> add the SPF (`TXT`) and DKIM (`CNAME`) DNS records at your DNS provider -> wait for **Verified** status in Resend.
4. Go to **API Keys -> Create API Key** -> choose **Sending access** -> store the `re_...` secret safely.
5. Decide your sender string, e.g. `EMAIL_FROM="ASPRAS <noreply@yourdomain.edu>"`.

## Step 4 — Backend + Intelligence Service Hosting (Render Free Blueprint via `render.yaml`, `$0/mo`, No Credit Card)
1. Sign up / log in at [dashboard.render.com](https://dashboard.render.com) with GitHub and connect `Greggart9/aspras`.
2. Click **New -> Blueprint**, pick `Greggart9/aspras`, and approve `render.yaml`. Render provisions both `aspras-intelligence` (ONNX Docker image, fits `512 MB` free RAM) and `aspras-api` (`apps/api/Dockerfile`).
3. On **Service 1 (`aspras-intelligence`) -> Environment**:
   - Paste `INTELLIGENCE_INTERNAL_SECRET` from Step 1 and redeploy. Copy its live `https://...onrender.com` URL.
4. On your **Cloudinary Dashboard** (free plan), copy your **Cloud Name**, **API Key**, and **API Secret**.
5. On **Service 2 (`aspras-api`) -> Environment**:
   - Paste `DATABASE_URL` (Neon), `RESEND_API_KEY`, `EMAIL_FROM`, `INTELLIGENCE_URL` (`https://<your-intelligence-service>.onrender.com`), `INTELLIGENCE_INTERNAL_SECRET` (same secret as Step 1), `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
   - Leave `APP_URL`, `WEB_ORIGIN`, and `CORS_ALLOWED_ORIGINS` as temporary placeholders until Step 5 gives you the Vercel URL, then update all three and redeploy.
   - Note `apps/api/Dockerfile` runs `pnpm --filter @aspras/api db:deploy` automatically before starting the API server.

## Step 5 — Frontend Hosting (Vercel Hobby `$0/mo`)
1. Sign up at [vercel.com](https://vercel.com) with GitHub and import `Greggart9/aspras` (Root Directory: `apps/web`).
2. Add environment variables in Vercel **Settings -> Environment Variables**:
   - `NEXT_PUBLIC_APP_URL` = `https://<your-vercel-domain>` (or custom domain)
   - `NEXT_PUBLIC_API_URL` = `/api/v1` *(critical so `__Host-` cookies stay same-origin!)*
   - `API_INTERNAL_URL` = `https://<your-express-domain>` (no trailing `/`)
   - `SESSION_COOKIE_NAME` = `__Host-aspras_session`
   - Optional: `NEXT_PUBLIC_INSTITUTION_NAME`
3. *(If using custom domain)* Add domain under Vercel **Settings -> Domains** and configure `A`/`CNAME` DNS records; then update Express `APP_URL`, `WEB_ORIGIN`, and `CORS_ALLOWED_ORIGINS` to match the final HTTPS URL exactly.

## Step 6 — Database Migration, Initial Production Admin & Warmup (Phase 19 Execution)
Once services are connected:
1. Run Prisma migrations against production Neon Postgres: `pnpm --filter @aspras/api db:deploy`.
2. Create the initial production `ADMIN` account interactively via secure TTY (never pass passwords as CLI arguments):
   ```bash
   NODE_ENV=production DATABASE_URL="..." pnpm --filter @aspras/api admin:create
   ```
3. Verify `https://<frontend>/api/v1/ready` returns **HTTP `200`** confirming both PostgreSQL and FastAPI `all-MiniLM-L6-v2` are healthy.
