# ASPRAS Environment Variable Inventory (Phase 18.5)

This document catalogs every environment variable referenced across the ASPRAS monorepo (source of truth: `apps/api/src/config/env.ts`, `apps/intelligence/app/core/config.py`, `apps/web/`, `docker-compose.yml`, and `.env.example` templates).

**Security Policy**:
- Actual credential values are **never** printed here or committed to Git.
- No database credentials, session secrets, Resend API keys, or `INTELLIGENCE_INTERNAL_SECRET` values ever use the `NEXT_PUBLIC_` prefix.

---

## 1. Root Project & Docker Compose (`.env` / `.env.example`)

| Variable | Purpose | Req / Opt | Local `.env` Status | External Account | Obtain / Generate | Scope | Sensitivity |
| :--- | :--- | :---: | :--- | :---: | :--- | :---: | :---: |
| `APP_ENV` | Root environment identifier (`development` / `production`) | Opt | Configured (`development`) | No | Set directly | Dev | Public |
| `WEB_URL` | Local developer reference URL for frontend | Opt | Dev placeholder (`http://localhost:3000`) | No | Hosting domain / dev URL | Dev | Public |
| `API_URL` | Local developer reference URL for API base | Opt | Dev placeholder (`http://localhost:4000/api/v1`) | No | Hosting API URL | Dev | Public |
| `API_PORT` | Local Express port override for `dev.sh` | Opt | Configured (`4000`) | No | Port number | Dev | Public |
| `INTELLIGENCE_URL` | Root FastAPI reference URL | Opt | Dev placeholder (`http://127.0.0.1:8000`) | No | Hosting private URL | Dev | Public |
| `INTELLIGENCE_PORT` | Root Uvicorn port for `pnpm dev:intelligence` | Opt | Configured (`8000`) | No | Port number | Dev | Public |
| `CORS_ALLOWED_ORIGINS` | Root CORS origin reference | Opt | Dev placeholder (`http://localhost:3000`) | No | Exact frontend origin(s) | Dev | Public |
| `POSTGRES_DB` | Docker Compose Postgres DB name | Dev req | Configured (`aspras`) | No | Any safe DB name | Dev | Config |
| `POSTGRES_USER` | Docker Compose Postgres username | Dev req | Configured (`aspras`) | No | Any safe DB role | Dev | Config |
| `POSTGRES_PASSWORD` | Docker Compose Postgres password | Dev req | Dev default (`aspras_local` length 12) | No | Replace before exposing DB | Dev | Secret |
| `POSTGRES_PORT` | Local Postgres port binding | Opt | Configured (`5432`) | No | Port number | Dev | Config |
| `DATABASE_URL` | Root Prisma/Compose DB URI | Dev req | Local DB URI (`localhost:5432`) | Neon (Prod) | Neon Dashboard (Prod) / local Postgres | Dev/Prod | Secret |
| `TEST_DATABASE_URL` | Isolated DB for `test:db` integration suite | Test req | Derived locally (`/aspras_test`) | No (local DB) | Same Postgres host + `/aspras_test` | Test | Secret |

---

## 2. Next.js Frontend (`apps/web/.env` / Vercel)

| Variable | Purpose | Req / Opt | Local `.env` Status | External Account | Obtain / Generate | Scope | Sensitivity |
| :--- | :--- | :---: | :--- | :---: | :--- | :---: | :---: |
| `NEXT_PUBLIC_APP_URL` | Canonical/OpenGraph site origin (`site.ts` suppresses localhost canonicals automatically) | Req (Prod) | Dev placeholder (`http://localhost:3000`) | Vercel / DNS | Vercel deployment URL or custom HTTPS domain | Dev/Prod | Public |
| `NEXT_PUBLIC_API_URL` | Browser fetch base (`/api/v1` recommended in Prod so `__Host-` cookies stay same-origin) | Req | Dev (`http://localhost:4000/api/v1`); `.env.example` sets `/api/v1` | No | Set `/api/v1` in Vercel so `next.config.ts` rewrites cleanly | Dev/Prod | Public |
| `NEXT_PUBLIC_INSTITUTION_NAME` | Optional university/institution branding name in `site.ts` | Opt | Unset (optional) | No | Institution display name string | Dev/Prod | Public |
| `API_INTERNAL_URL` | Server-side Express origin for middleware `/auth/me`, SSR pages & `/api/v1/*` rewrites | Req (Prod) | Implicit default (`http://127.0.0.1:4000`); centralized via `server-api-url.ts` | API Host (Railway/Render) | Express HTTPS domain (e.g. `https://api-...up.railway.app`) | Dev/Prod | Config (Server-only) |
| `SESSION_COOKIE_NAME` | Must match Express cookie name (`aspras_session` locally; `__Host-aspras_session` in HTTPS Prod) | Prod match | Unset (defaults `aspras_session`; `middleware.ts` & `auth.ts` also check `__Host-aspras_session`) | No | Match Express (`__Host-aspras_session` in HTTPS Prod) | Dev/Prod | Config |

---

## 3. Express Backend (`apps/api/.env` / Railway or VPS)

### Core Server, Security & Origins
| Variable | Purpose | Req / Opt | Local `.env` Status | External Account | Obtain / Generate | Scope | Sensitivity |
| :--- | :--- | :---: | :--- | :---: | :--- | :---: | :---: |
| `NODE_ENV` | Runtime mode (`development` / `test` / `production`) | Req (Prod) | Configured (`development`) | No | Set `production` on host | Dev/Test/Prod | Public |
| `HOST` | Bind interface (`127.0.0.1` local, `0.0.0.0` containers) | Opt | Default (`127.0.0.1`) | No | Set `0.0.0.0` in hosted containers | Dev/Prod | Config |
| `PORT` | HTTP listen port (platforms often inject `$PORT`) | Opt | Configured (`4000`) | Hosting | Platform `$PORT` or `4000` | Dev/Prod | Config |
| `REQUEST_BODY_LIMIT` | Max JSON request size (`^\d+(b\|kb\|mb)$`) | Opt | Default (`1mb`) | No | Keep `1mb` | Dev/Prod | Config |
| `TRUST_PROXY` | Required `true` behind reverse proxy so `req.ip` & `req.protocol` work cleanly for rate limit & cookies | **Req (Prod)** | Default (`false`) | No | Set `true` behind Railway/Render/Nginx | Dev/Prod | Config |
| `APP_URL` | Public web origin used in activation & password reset emails + CSRF check | **Req (Prod)** | Default/unset (`WEB_ORIGIN` fallback) | Vercel / DNS | Exact HTTPS frontend origin | Dev/Prod | Config |
| `WEB_ORIGIN` | Primary web origin fallback for CORS/APP_URL | Req (Prod) | Dev placeholder (`http://localhost:3000`) | Vercel / DNS | Exact HTTPS frontend origin | Dev/Prod | Config |
| `CORS_ALLOWED_ORIGINS` | Comma-separated exact HTTPS origins (`*` rejected) | Req (Prod) | Dev placeholder (`http://localhost:3000`) | Vercel / DNS | Exact frontend origin(s), no trailing slash | Dev/Prod | Config |

### PostgreSQL Database
| Variable | Purpose | Req / Opt | Local `.env` Status | External Account | Obtain / Generate | Scope | Sensitivity |
| :--- | :--- | :---: | :--- | :---: | :--- | :---: | :---: |
| `DATABASE_URL` | Primary PostgreSQL + `pgvector` connection string (`?sslmode=require` in Prod) | **Req** | Local Postgres (`localhost:5432/aspras`) | **Neon** | Neon Console -> Connection Details | Dev/Prod | **Secret** |
| `TEST_DATABASE_URL` | Integration test database (`aspras_test`) | Test only | Derived (`aspras_test`) | No | Local Postgres `aspras_test` | Test | Secret |
| `DB_HEALTH_TIMEOUT_MS` | `/api/v1/ready` DB ping timeout (`100–30000`) | Opt | Default (`3000`) | No | Keep `3000`–`5000` for serverless Postgres wakeups | Dev/Prod | Config |

### Sessions & Tokens
| Variable | Purpose | Req / Opt | Local `.env` Status | External Account | Obtain / Generate | Scope | Sensitivity |
| :--- | :--- | :---: | :--- | :---: | :--- | :---: | :---: |
| `SESSION_COOKIE_NAME` | Base cookie name (`__Host-` auto-added in `production`) | Opt | Default (`aspras_session`) | No | Leave `aspras_session` (`__Host-aspras_session` auto) | Dev/Prod | Config |
| `CSRF_COOKIE_NAME` | Double-submit CSRF cookie (`__Host-` auto-added in `production`) | Opt | Default (`aspras_csrf`) | No | Leave `aspras_csrf` (`__Host-aspras_csrf` auto) | Dev/Prod | Config |
| `SESSION_TTL_HOURS` | Max session lifetime (`1–720`) | Opt | Default (`168`) | No | `168` (7 days) | Dev/Prod | Config |
| `SESSION_IDLE_TIMEOUT_HOURS` | Sliding idle expiry (`1–168`) | Opt | Default (`24`) | No | `24` hours | Dev/Prod | Config |
| `ACTIVATION_TOKEN_TTL_HOURS` | Staff invitation token lifetime (`1–168`) | Opt | Default (`48`) | No | `48` hours | Dev/Prod | Config |
| `PASSWORD_RESET_TOKEN_TTL_MINUTES` | Reset link expiry (`5–180`) | Opt | Default (`30`) | No | `30` minutes | Dev/Prod | Config |

### Transactional Email
| Variable | Purpose | Req / Opt | Local `.env` Status | External Account | Obtain / Generate | Scope | Sensitivity |
| :--- | :--- | :---: | :--- | :---: | :--- | :---: | :---: |
| `EMAIL_PROVIDER` | `development` locally, **`resend` required in production** | **Req (Prod)** | Development-only (default `development`) | **Resend** | Set `resend` in production (`env.ts` blocks `development` in Prod) | Dev/Prod | Config |
| `RESEND_API_KEY` | Resend Bearer API key (`re_...`) | **Req (Prod)** | **Missing** | **Resend** | Resend Dashboard -> API Keys -> Create Key | Prod | **Secret** |
| `EMAIL_FROM` | Verified sender identity (e.g. `ASPRAS <noreply@yourdomain.edu>`) | **Req (Prod)** | Placeholder (`example.edu` blocked in Prod) | **Resend + DNS** | Verify sending domain in Resend Domains | Dev/Prod | Config |
| `DEV_MAIL_DIR` | Local captured email directory | Dev only | Default (`.local-mail`) | No | Dev testing only | Dev | Config |

### Intelligence Client, Thresholds & Worker
| Variable | Purpose | Req / Opt | Local `.env` Status | External Account | Obtain / Generate | Scope | Sensitivity |
| :--- | :--- | :---: | :--- | :---: | :--- | :---: | :---: |
| `INTELLIGENCE_URL` / `INTELLIGENCE_SERVICE_URL` | Private URL of Python FastAPI service | **Req** | Local (`http://127.0.0.1:8000`) | Railway / VPS | Internal private host (e.g. `http://intelligence.railway.internal:8000`) | Dev/Prod | Config |
| `INTELLIGENCE_INTERNAL_SECRET` | Shared `X-Internal-Secret` (>= 16 chars in Prod; placeholder rejected) | **Req (Prod)** | Configured locally (64 hex chars, matched with FastAPI) | No | Self-generate: `openssl rand -hex 32` | Dev/Prod | **Secret** |
| `INTELLIGENCE_TIMEOUT_MS` | `/ready` health check timeout (`100–30000`) | Opt | Configured (`3000`) | No | Set `5000` in Prod | Dev/Prod | Config |
| `INTELLIGENCE_REQUEST_TIMEOUT_MS` | ML inference call timeout (`500–120000`) | Opt | Default (`30000`) | No | `30000`–`60000` | Dev/Prod | Config |
| `INTELLIGENCE_MODEL_ID` | Expected Sentence Transformer ID | Opt | Default (`sentence-transformers/all-MiniLM-L6-v2`) | No | Match FastAPI service | Dev/Prod | Config |
| `INTELLIGENCE_MODEL_REVISION` | Expected HF commit revision | Opt | Optional (`1110a243fdf4706b3f48f1d95db1a4f5529b4d41`) | No | From `model-metadata.json` | Dev/Prod | Config |
| `INTELLIGENCE_WORKER_ENABLED` | Runs background `IntelligenceJob` polling loop inside Express (`server.ts`) | **Req (Prod)** | Configured (`true` locally) | No | `true` in API (or dedicated worker instance) | Dev/Prod | Config |
| `INTELLIGENCE_WORKER_CONCURRENCY` | Worker jobs processed concurrently (`1–4`) | Opt | Default (`1`) | No | Keep `1` on starter RAM tiers | Dev/Prod | Config |
| `INTELLIGENCE_MAX_ATTEMPTS` | Retries per job (`1–10`) | Opt | Default (`3`) | No | `3` | Dev/Prod | Config |
| `INTELLIGENCE_CLASSIFICATION_THRESHOLD` | Semantic label threshold (`-1` to `1`) | Opt | Default (`0.35`) | No | Validated in Phase 14/18 | Dev/Prod | Config |
| `INTELLIGENCE_CLASSIFICATION_MAX_LABELS` | Max suggested areas (`1–10`) | Opt | Default (`3`) | No | `3` | Dev/Prod | Config |
| `INTELLIGENCE_KEYWORDS_MAX` | Max keyword suggestions (`1–15`) | Opt | Default (`8`) | No | `8` | Dev/Prod | Config |
| `INTELLIGENCE_KEYWORDS_MMR_LAMBDA` | MMR diversity factor (`0–1`) | Opt | Default (`0.7`) | No | `0.7` | Dev/Prod | Config |
| `INTELLIGENCE_SEARCH_TIMEOUT_MS` | Live search query embed timeout (`200–30000`) | Opt | Default (`5000`) | No | `5000` | Dev/Prod | Config |
| `INTELLIGENCE_SEARCH_PROFILE_THRESHOLD` | Profile cosine floor | Opt | Default (`0.25`) | No | `0.25` | Dev/Prod | Config |
| `INTELLIGENCE_SEARCH_RESEARCH_THRESHOLD` | Expertise cosine floor | Opt | Default (`0.25`) | No | `0.25` | Dev/Prod | Config |
| `INTELLIGENCE_SEARCH_RRF_K` | Weighted RRF smoothing constant (`1–500`) | Opt | Default (`60`) | No | `60` | Dev/Prod | Config |
| `INTELLIGENCE_SEARCH_CANDIDATE_LIMIT` | Pre-RRF pgvector limit (`10–200`) | Opt | Default (`60`) | No | `60` | Dev/Prod | Config |
| `INTELLIGENCE_COLLAB_*` | `PROFILE_THRESHOLD` (`0.25`), `RESEARCH_THRESHOLD` (`0.25`), `MIN_SCORE` (`0.22`), `CANDIDATE_LIMIT` (`100`) | Opt | Defaults configured | No | Tune only with offline eval | Dev/Prod | Config |

### Profile Photograph Storage
| Variable | Purpose | Req / Opt | Local `.env` Status | External Account | Obtain / Generate | Scope | Sensitivity |
| :--- | :--- | :---: | :--- | :---: | :--- | :---: | :---: |
| `PROFILE_IMAGE_STORAGE_PROVIDER` | `"local"` (disk/volume) or `"cloudinary"` (stateless cloud storage) | Req | Default (`local`) | **Cloudinary** (Prod free tier) | Set `cloudinary` on Render Free | Dev/Prod | Config |
| `PROFILE_IMAGE_STORAGE_PATH` | Local directory for UUID WebP photos when provider is `"local"` | Local req | Default (`.local-uploads/profile-photos`) | No | Local/volume path (`chmod 700`) | Dev/Volume | Config |
| `PROFILE_IMAGE_MAX_BYTES` | Upload cap (`65536–10485760`) | Opt | Default (`2097152`, 2 MB) | No | Keep `2097152` | Dev/Prod | Config |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name (`PROFILE_IMAGE_STORAGE_PROVIDER=cloudinary`) | Prod req | Unset | **Cloudinary** | Cloudinary Dashboard -> Product Environment | Prod | Config |
| `CLOUDINARY_API_KEY` | Cloudinary API key (`PROFILE_IMAGE_STORAGE_PROVIDER=cloudinary`) | Prod req | Unset | **Cloudinary** | Cloudinary Dashboard -> API Keys | Prod | Config |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret for signing private uploads/downloads/deletes | Prod req | Unset | **Cloudinary** | Cloudinary Dashboard -> API Keys | Prod | **Secret** |
| `CLOUDINARY_FOLDER` | Cloudinary private asset folder prefix (`[A-Za-z0-9/_-]+`) | Opt | Default (`aspras/profile-photos`) | No | Set folder prefix | Dev/Prod | Config |

---

## 4. Python Intelligence Service (`apps/intelligence/.env` / Railway or VPS)

| Variable | Purpose | Req / Opt | Local `.env` Status | External Account | Obtain / Generate | Scope | Sensitivity |
| :--- | :--- | :---: | :--- | :---: | :--- | :---: | :---: |
| `APP_ENV` | `development` or `production` (enforces secret length in `production`) | **Req (Prod)** | Configured (`development`) | No | Set `production` on host | Dev/Prod | Public |
| `HOST` | FastAPI listen address (`127.0.0.1` local, `0.0.0.0` container) | Opt | Configured (`127.0.0.1`) | No | `0.0.0.0` in Docker/Railway | Dev/Prod | Config |
| `PORT` | Uvicorn port | Opt | Configured (`8000`) | Hosting | Platform `$PORT` or `8000` | Dev/Prod | Config |
| `INTELLIGENCE_MODEL_ID` / `MODEL_NAME` | Hugging Face Sentence Transformer repo ID | Req | `MODEL_NAME=sentence-transformers/all-MiniLM-L6-v2` | Optional (HF public) | Public repo `sentence-transformers/all-MiniLM-L6-v2` | Dev/Prod | Config |
| `INTELLIGENCE_MODEL_REVISION` | Pinned commit SHA matching cached weights | Rec (Prod) | Unset in `.env` (resolved `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`) | No | Copy from `prepare_model.py` output | Dev/Prod | Config |
| `INTELLIGENCE_RUNTIME` | Inference backend (`auto`, `sentence_transformers`, or lightweight `onnx`) | Rec (Prod) | Default (`auto`) | No | Set `onnx` for `512 MB` Docker containers (`requirements-prod.txt`) | Dev/Prod | Config |
| `INTELLIGENCE_ONNX_FILE` | Relative ONNX model path inside HF snapshot when `runtime=onnx` | Opt | Default (`onnx/model.onnx`) | No | Keep `onnx/model.onnx` | Dev/Prod | Config |
| `INTELLIGENCE_DEVICE` | `cpu`, `mps`, or `auto` (`cpu` forced on `onnx` runtime) | Opt | Default (`cpu`) | No | `cpu` on Linux production | Dev/Prod | Config |
| `INTELLIGENCE_EMBEDDING_DIMENSION` | Matches `pgvector` `vector(384)` column | Opt | Default (`384`) | No | Must match schema (`384`) | Dev/Prod | Config |
| `INTELLIGENCE_BATCH_SIZE` | Torch encoding mini-batch size (`1–64`) | Opt | Default (`16`) | No | `16` | Dev/Prod | Config |
| `INTELLIGENCE_MAX_BATCH_ITEMS` | Max items per API request (`1–32`) | Opt | Default (`16`) | No | `16` | Dev/Prod | Config |
| `INTELLIGENCE_CHUNK_TOKENS` | Max tokens per chunk (`32–512`) | Opt | Default (`220`) | No | `220` | Dev/Prod | Config |
| `INTELLIGENCE_CHUNK_OVERLAP` | Token overlap (`0–128`, `< chunk_tokens`) | Opt | Default (`32`) | No | `32` | Dev/Prod | Config |
| `INTELLIGENCE_MAX_TEXT_CHARS` | Input text cap (`256–100000`) | Opt | Default (`24000`) | No | `24000` | Dev/Prod | Config |
| `INTELLIGENCE_MAX_CHUNKS_PER_DOCUMENT` | Chunk cap (`1–64`) | Opt | Default (`32`) | No | `32` | Dev/Prod | Config |
| `INTELLIGENCE_MAX_REQUEST_BYTES` | FastAPI request size guard (`16384–2097152`) | Opt | Default (`524288`) | No | `524288` | Dev/Prod | Config |
| `INTELLIGENCE_MAX_CONCURRENT_INFERENCES` | Thread/semaphore guard (`1–8`) | Opt | Default (`2`) | No | Keep `1–2` on 1–2 GB RAM tier | Dev/Prod | Config |
| `INTELLIGENCE_LOCAL_FILES_ONLY` | Disables runtime Hugging Face network calls | Rec (Prod) | Default (`true`) | No | Bake model in Docker image with `prepare_model.py`, then keep `true` | Dev/Prod | Config |
| `INTELLIGENCE_EAGER_LOAD` | Loads model at server startup (~4.4s load locally) | Rec (Prod) | Configured (`true`) | No | `true` for fast first query | Dev/Prod | Config |
| `INTELLIGENCE_INTERNAL_SECRET` | Must match Express (`>= 16` chars required when `APP_ENV=production`) | **Req (Prod)** | Configured locally (64 hex chars, matches Express) | No | Self-generate: `openssl rand -hex 32` | Dev/Prod | **Secret** |
| `HF_HOME` / `HF_TOKEN` | Optional Hugging Face cache directory & read token during container build | Opt | Unset | Optional HF | Free HF Read Token avoids shared build IP rate limits | Build | Secret (`HF_TOKEN`) |
