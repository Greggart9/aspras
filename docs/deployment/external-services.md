# ASPRAS External Services, Providers & Cost Analysis (Phase 18.5)

This guide evaluates every external service genuinely required to deploy ASPRAS (`apps/web`, `apps/api` + worker, `apps/intelligence`, PostgreSQL + `pgvector`, email, and media storage), grounded in observed resource measurements and current 2026 provider limits.

---

## 1. Hosting & Runtime Resource Constraints Found in Code

Before selecting providers, two architectural facts from the codebase must drive hosting decisions:
1. **Python ML Memory Footprint**: Locally loading `sentence-transformers/all-MiniLM-L6-v2` with PyTorch on CPU measured **`372.9 MB` peak RSS** (`~4.4 s` cold load time) before handling concurrent inference requests. Any **512 MB RAM** host (such as Render's free or `$7/mo` Starter tiers) risks OOM kills under concurrent API calls. **Minimum safe allocation for `apps/intelligence` is `1 GB–2 GB` RAM.**
2. **Cookie Domain Security (`__Host-` Prefix)**: In `NODE_ENV=production`, Express enforces `__Host-aspras_session` and `__Host-aspras_csrf` (`httpOnly`, `secure`, `sameSite=lax`, `path=/`, host-only). The browser will **reject or fail to send** these cookies across subdomains unless Express sits behind Next.js same-origin rewrites (`NEXT_PUBLIC_API_URL=/api/v1` rewritten via `API_INTERNAL_URL`).
3. **Background Worker & Persistent Media Disk**: `apps/api` runs an optional in-process worker (`INTELLIGENCE_WORKER_ENABLED=true`) and currently implements `"local"` disk photo storage (`PROFILE_IMAGE_STORAGE_PATH`), which requires a persistent volume until an S3/R2 adapter is added in Phase 19.

---

## 2. Service-by-Service Breakdown

### A. Frontend Hosting (`apps/web` — Next.js 15 App Router)
- **Why needed**: Serves SSR pages, Edge middleware auth checks, and `/api/v1/*` rewrites to Express over HTTPS.
- **Recommended Provider**: **Vercel** ([vercel.com](https://vercel.com)) | Alternatives: Railway Web Service, Render Web Service.
- **Free Plan Sufficient?**: **Yes** for an undergraduate academic project / MVP demo (Hobby plan: **`$0/month`**, `100 GB` bandwidth/mo, `1,000,000` serverless invocations/mo, automatic SSL, up to `10s–60s` function timeout; Next.js `rewrites()` network proxy up to `120s`, well above Express's `30s` intelligence timeout). *Caveat*: Vercel Hobby limits Image Optimization to `5,000` transformations/month; ASPRAS serves WebP photos via Express endpoints rather than heavy Vercel image transforms.
- **Setup Steps**:
  1. Sign up with your GitHub account (`Greggart9`) at [vercel.com/signup](https://vercel.com/signup).
  2. Click **Add New -> Project** -> import `Greggart9/aspras` -> set **Root Directory** to `apps/web`.
  3. Set environment variables under **Project Settings -> Environment Variables** (`NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL=/api/v1`, `API_INTERNAL_URL`, `SESSION_COOKIE_NAME=__Host-aspras_session`).
- **Verification**: Visit `https://<your-app>.vercel.app/staff` and check `/api/v1/health` returns Express JSON cleanly.

### B. Managed PostgreSQL + `pgvector` Database
- **Why needed**: Application source of truth across 16 Prisma migrations and 384-d cosine vector queries (`<=>`).
- **Recommended Provider**: **Neon** ([neon.tech](https://neon.tech) / [neon.com](https://neon.com)) | Alternatives: Supabase Postgres (Free `500 MB`, pauses after 7 days inactivity), Railway Postgres volume (`~$5/mo` pool).
- **Free Plan Sufficient?**: **Yes** for undergraduate MVP scale (Neon Free Tier: **`$0/month`**, `1 GB` Postgres storage per project, `100` compute-hours/month up to `2 CU`, native `pgvector` support, no credit card required). *Trade-off*: Free computes auto-suspend after `5` minutes of inactivity (few-hundred-ms wake-up latency on next request; keep `DB_HEALTH_TIMEOUT_MS=5000`).
- **Setup Steps**:
  1. Sign up at [console.neon.tech](https://console.neon.tech) -> **New Project** -> Postgres **16** -> closest region to your Railway/Render backend (e.g., `eu-central-1` or `us-east-1`).
  2. In Neon **SQL Editor**, verify/enable extension: `CREATE EXTENSION IF NOT EXISTS vector;`
  3. Open **Dashboard -> Connection Details** -> select **Pooled connection** (or direct connection for migrations) -> copy PostgreSQL URI (`?sslmode=require`).
- **Env Var**: `DATABASE_URL` in `apps/api` (plus direct URI when running `prisma migrate deploy`).

### C. Express API (`apps/api`) + Python Intelligence (`apps/intelligence`) + Worker + Media Disk
- **Why NOT Free Tier PaaS (e.g., Render Free)**: Free tiers (`512 MB` RAM) spin down after 15 minutes of inactivity (stopping the `IntelligenceJob` worker and dropping active uploads on ephemeral disks) and OOM-kill PyTorch (`~373 MB` baseline RSS + framework overhead).
- **Recommended Primary Option — Railway Hobby Plan** ([railway.com](https://railway.com)):
  - **Pricing & Limits**: **`$5/month` base** (includes **`$5` monthly usage credit**; metered at `$10/GB/mo` RAM, `$20/vCPU/mo` CPU, `$0.15/GB/mo` persistent volume). Always-on services (no sleeping), private internal networking (`*.railway.internal`), persistent volumes for profile photos and HF model cache.
  - **Estimated Total Cost for Both Services + Volume**:
    - `apps/api` (`~256–384 MB` idle RAM, 1 small vCPU active bursts + `1 GB` photo volume): `~$3–$5/mo` resource usage.
    - `apps/intelligence` (`~600 MB–1 GB` resident RAM with eager-loaded MiniLM + HF cache): `~$6–$10/mo` resource usage.
    - **Realistic Total on Railway Hobby**: **`~$8–$15/month`** (first `$5` covered by subscription fee, remainder metered).
- **Zero-Cost (`$0/month`, No Credit Card) Alternative — Render Free + Hugging Face Spaces**:
  - **Express API (`apps/api`) on Render Free** ([render.com](https://render.com)): **`$0/month`**, **no credit card required**, `512 MB` RAM, `750` free instance hours/month (sufficient for Node/Express alone since PyTorch runs on Hugging Face). *Trade-offs*: sleeps after `15 minutes` idle (`30–60s` cold start on first request), pauses the in-process worker while sleeping, and uses ephemeral disk (pair with a no-card cloud photo store like Supabase Storage Free `1 GB` or Cloudinary Free in Phase 19 if photo persistence across redeploys is needed).
  - **Python Intelligence (`apps/intelligence`) on Hugging Face Spaces (`Docker` SDK, `cpu-basic`)** ([huggingface.co/spaces](https://huggingface.co/spaces)): **`$0/month`**, **no credit card required**, `2 vCPU, 16 GB RAM, 50 GB` disk, port `7860`, protected via `INTELLIGENCE_INTERNAL_SECRET` Space secret. Easily holds `all-MiniLM-L6-v2` (`372.9 MB` RSS) with zero OOM risk; sleeps only after **48 hours** of zero traffic.
- **Low-Cost Fixed-Price Alternative — Single Docker VPS (`$5–$12/month` flat)**:
  - **Hetzner Cloud CX22** (`2 vCPU, 4 GB RAM, 40 GB NVMe`: `~€3.79–€4.59/mo`, **`~$5/mo`**) or **DigitalOcean Droplet** (`2 GB RAM`: `$12/mo`). Runs `apps/api`, `apps/intelligence`, persistent photos folder, and free Caddy automatic HTTPS on one server with zero risk of PyTorch OOM or variable billing surprises.
- **Student Free Credit Option**: Verified university students can apply for the **GitHub Student Developer Pack** ([education.github.com/pack](https://education.github.com/pack)) to obtain **`$100` Microsoft Azure credit** plus a free 1-year `.me`/`.tech` domain (for Resend custom domain verification). *(Note: DigitalOcean left the GitHub Student Pack.)*
- **Alternative (Render Starter + Standard)**: `apps/api` Starter (`512 MB`, `$7/mo`) + `1 GB` Disk (`$0.25/mo`) + `apps/intelligence` Standard (`2 GB` RAM, `$25/mo`) = **`$32.25/month`** (more expensive because Render has no intermediate tier between `512 MB` and `2 GB`).

### D. Transactional Email Delivery (`RESEND`)
- **Why needed**: Account activation invitations (`/admin/staff` onboarding) and forgot-password recovery (`/forgot-password`). Express rejects `EMAIL_PROVIDER=development` in `NODE_ENV=production`.
- **Recommended Provider**: **Resend** ([resend.com](https://resend.com)) | Alternatives: Postmark, Mailgun, Amazon SES.
- **Free Plan Sufficient?**: **Yes** (Free tier: **`$0/month`**, `3,000` emails/month, hard cap `100` emails/day, up to `3` verified custom domains).
- **Important Sending Rule**: Without verifying your own custom domain (DNS SPF/DKIM records), Resend restricts free testing (`onboarding@resend.dev`) strictly to your own Resend account email address — you **cannot** email test lecturer accounts unless you verify a sending domain!
- **Setup & Credentials**:
  1. Sign up at [resend.com/signup](https://resend.com/signup) and verify your email.
  2. Navigate to **Domains -> Add Domain** -> add TXT (SPF) and CNAME (DKIM) DNS records at your registrar -> wait for **Verified**.
  3. Navigate to **API Keys -> Create API Key** (`Sending access`, scoped to your verified domain) -> copy `re_...` key.
- **Env Vars**: `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM="ASPRAS <noreply@yourdomain.com>"`.

### E. Profile Photograph Storage (Now vs Phase 19)
- **Current Code Reality**: `apps/api/src/integrations/storage/profile-photo.storage.ts` implements **only `local` filesystem storage** (`PROFILE_IMAGE_STORAGE_PROVIDER=local`).
- **Immediate Production Path**: Attach a **Railway Persistent Volume** (`1 GB`, **`~$0.15/mo`**) mounted at `/data/profile-photos` and set `PROFILE_IMAGE_STORAGE_PATH=/data/profile-photos`.
- **Recommended Phase 19 Upgrade (Optional / Required for `$0` Ephemeral Hosts like Render Free)**: Add an S3/REST storage adapter for **Cloudflare R2** ([cloudflare.com/developer-platform/r2](https://www.cloudflare.com/developer-platform/products/r2/) — Free `10 GB`, zero egress; card required), OR **Supabase Storage Free** (`1 GB`, no credit card) / **Cloudinary Free** (`25` credits/mo, no credit card) so profile photos persist without a paid container disk.

### F. Domain, DNS & SSL/HTTPS
- **For Pure Local / Staging Demo**: `$0/month` (`*.vercel.app` and `*.up.railway.app` come with automatic TLS/HTTPS). *Limitation*: Resend cannot send emails to arbitrary external staff addresses without a domain you control.
- **For Complete Multi-User Academic Evaluation / Production**: Register an inexpensive domain (e.g., Cloudflare Registrar / Namecheap: **`~$10–$12/year`**, `~$1/month`), manage DNS via **Cloudflare DNS** (`$0/month`), point apex/`www` to Vercel (automatic SSL) and subdomain `mail.`/SPF/DKIM to Resend.

### G. GitHub, Hugging Face, Monitoring & Backups
- **GitHub (`$0/month`)**: Existing remote `https://github.com/Greggart9/aspras.git` already hosts the repository; authorize Vercel and Railway GitHub Apps for deploy-on-push.
- **Hugging Face (`$0/month`, Optional)**: `sentence-transformers/all-MiniLM-L6-v2` is public and cached/baked cleanly with `prepare_model.py`. An optional free read token (`HF_TOKEN`) prevents anonymous Docker-build download throttling.
- **Monitoring & Backups (`$0/month`)**: Built-in Vercel/Railway logs + Neon automatic point-in-time/branch history (`Free` tier) + manual `pg_dump` snapshots before migrations satisfy MVP academic defense needs cleanly without paid APM tools.
