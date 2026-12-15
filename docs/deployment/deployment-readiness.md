# ASPRAS Phase 18.5 Deployment Readiness & Architecture Compatibility

## 1. Existing Integrations & Verification Status

Status taxonomy: `Configured and verified` | `Configured but unverified` | `Missing configuration` | `Development-only configuration` | `Requires manual action` | `Not required`.

| Integration / Component | Classification | Empirical Evidence Checked |
| :--- | :--- | :--- |
| PostgreSQL 16 + `pgvector` (`localhost:5432`) | **Configured and verified** (Dev) / **Requires manual action** (Prod) | Connected locally (`PostgreSQL 16.16`, `pgvector 0.8.7`), 16 migrations deployed (`faculties=3`, `departments=6`, `staff=12`, `publications=24`); production Neon DB awaits user setup. |
| Express ↔ Python FastAPI + `X-Internal-Secret` | **Configured and verified** | `INTERNAL_SECRET_PARITY: true` (both 64 hex chars in local `.env`s); HTTP `401` enforced without/wrong secret, `200` with valid secret; Express `/api/v1/ready` verified `200`. |
| Sentence Transformer (`all-MiniLM-L6-v2`) | **Configured and verified** | Local HF snapshot resolved cleanly at rev `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`, `dim=384`, `device=cpu`, `smokeVectorNorm=1.0`, `peak_rss_mb=372.9 MB`. |
| Express ↔ Frontend (`@aspras/web`) Communication | **Configured and verified** | Server API URL helper (`server-api-url.ts`), Next.js `/api/v1/*` rewrites, CORS allowlist, CSRF double-submit & `middleware.ts` verified across 26 routes in Chrome E2E. |
| Intelligence Background Worker | **Configured and verified** (Dev in-process) / **Requires production host sizing** | `INTELLIGENCE_WORKER_ENABLED=true` locally in `apps/api/.env`; integration test #13–#17 verified lease polling & recovery. |
| Transactional Email (`EMAIL_PROVIDER`) | **Development-only configuration** (Local) / **Missing configuration** (Prod) | Local uses `.local-mail` capture (`EMAIL_PROVIDER=development`); `RESEND_API_KEY` is missing and `EMAIL_FROM` uses `@example.edu` (now explicitly blocked in `NODE_ENV=production` by `parseEnv`). |
| Profile Photograph Storage | **Implemented** (`local` & `cloudinary`) | Implements both `local` disk adapter (`.local-uploads/profile-photos`) and authenticated `cloudinary` REST adapter (covered by mocked requests) (`PROFILE_IMAGE_STORAGE_PROVIDER=cloudinary`) wired via `createProfilePhotoStorageFromEnv`. |
| Hugging Face API Key (`HF_TOKEN`) | **Not required** (Optional for build rate-limit mitigation) | Model is public; offline `INTELLIGENCE_LOCAL_FILES_ONLY=true` runs without network once Docker image caches weights via `prepare_model.py`. |

---

## 2. Production Deployment Compatibility Assessment

| Concern | Codebase / Empirical Constraint | Architecture Decision & Guardrail |
| :--- | :--- | :--- |
| **Python Memory (`ONNX Runtime` in Prod vs `PyTorch` in Dev)** | Loading `torch 2.8` + `sentence-transformers` consumed **`372.9 MB` RSS** (tight on `512 MB` tiers). Production `Dockerfile` uses `INTELLIGENCE_RUNTIME=onnx` (`onnxruntime` + `tokenizers` + `onnx/model.onnx`) to stay comfortably under **`512 MB` RAM**. | Use `apps/intelligence/Dockerfile` (`INTELLIGENCE_RUNTIME=onnx`, `INTELLIGENCE_BATCH_SIZE=8`, `INTELLIGENCE_MAX_CONCURRENT_INFERENCES=1`) on Render Free (`512 MB` RAM), keeping PyTorch optional for local dev/eval. |
| **Process Sleeping & Background Worker** | `server.ts` runs `createIntelligenceWorkerLoop()` in-process when `INTELLIGENCE_WORKER_ENABLED=true`. | Sleeping platforms pause background `IntelligenceJob` drainage and lose uploads on ephemeral filesystems. Use an always-on host (**Railway Hobby** or **VPS**). |
| **Same-Origin `__Host-` Session & CSRF Cookies** | Express sets `__Host-aspras_session` & `__Host-aspras_csrf` in `production` (`secure`, host-only, `path=/`). | Set Vercel `NEXT_PUBLIC_API_URL=/api/v1` and `API_INTERNAL_URL=https://<express-host>`, plus Express `TRUST_PROXY=true` so browser cookies remain same-origin on the frontend domain. |
| **Request Timeouts** | Vercel Hobby serverless routes default 10s (configurable up to 60s), `rewrites()` network proxy 120s. | Keep Next.js SSR timeouts conservative (`4s–8s` already configured); classification/embedding heavy jobs run asynchronously via the PostgreSQL worker rather than blocking HTTP requests. |
| **Database Connection Limits & Neon Auto-Suspend** | Neon Free auto-suspends after `5` minutes idle (`~300–500ms` cold wake); Prisma connection pool defaults work best with Neon's `-pooler` URL. | Keep `DB_HEALTH_TIMEOUT_MS=5000` in production and use Neon's pooled URI for runtime + direct URI for `prisma migrate deploy`. |
| **Media Persistence** | Supports `local` persistent disk (`/data/profile-photos`) or stateless `cloudinary` authenticated assets (`type=authenticated`). | Use `PROFILE_IMAGE_STORAGE_PROVIDER=cloudinary` on stateless hosts such as Render Free; Express retrieves images using signed requests and applies profile visibility before serving them. If legacy `private` Cloudinary assets exist, protect their derivatives with Strict Transformations and migrate their delivery type to `authenticated`. [Cloudinary media access](https://cloudinary.com/documentation/control_access_to_media) |

---

## 3. Recommended Hosting Topology (`$0/month` Render Free Blueprint, or `~$5–$15/month` Always-On)

- **Zero-Cost Student Stack (`$0/month`, No Credit Card Required — Configured via `render.yaml`)**:
  - Frontend: **Vercel Hobby** (`$0/mo`, automatic HTTPS, Next.js `/api/v1/*` proxy rewrites)
  - Express API + Worker (`apps/api/Dockerfile`): **Render Free** (`$0/mo`, `512 MB` RAM, sleeps after `15m` idle)
  - Python Intelligence ONNX (`apps/intelligence/Dockerfile`): **Render Free** (`$0/mo`, `512 MB` RAM, `INTELLIGENCE_RUNTIME=onnx`)
  - Database: **Neon Free** (`$0/mo`, PostgreSQL 16 + `pgvector`)
  - Email: **Resend Free** (`$0/mo`)
  - Profile Photos: **Cloudinary Free** (`$0/mo`, private authenticated WebP storage via `PROFILE_IMAGE_STORAGE_PROVIDER=cloudinary`)
  - *Trade-off*: Render Free services spin down after `15` minutes of inactivity (`~30–60s` cold wake on the first request) and pause background job polling while sleeping.
- **Always-On Upgrade Option (`~$5–$15/month`)**:
  - Upgrade both Render services to Starter (`$7/mo` each), move `api` + `intelligence` to **Railway Hobby** (`$5/mo` + metered usage), or run Docker Compose on a **4 GB RAM VPS (`~$5/mo`)**.

---

## 4. Phase 19 Readiness Verdict

**Codebase Readiness: READY (subject to external user setup).**  
All application code, Prisma migrations, environment schemas, security guards, and offline model loading are verified. Phase 19 deployment cannot start until the user completes the external account, domain/Resend verification, and hosting credential provisioning steps in `docs/deployment/manual-setup-checklist.md`.
