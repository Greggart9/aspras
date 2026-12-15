# ASPRAS — Intelligent Academic Staff Profiling and Research Analytics System

ASPRAS (**Development of an Intelligent-based University Academic Staff Profiling and Research Analytics System**) is a single-university academic platform designed around three pillars: **(1) Academic Staff Profiling** (primary foundation), **(2) Research and Research Analytics** (enriching scholarly contributions), and **(3) Intelligence** (planned natural-language staff discovery, semantic expertise search, classification, and collaborator recommendations).

> **Current status — Phase 18.** Academic staff profiling remains the foundation of ASPRAS. Individual and institutional research analytics, automated verification, and synthetic intelligence evaluations are implemented. Human usability sessions and independent faculty annotation are pending. [Development progress](docs/development-progress.md) · [Test plan](docs/testing/test-plan.md) · [Evaluation methodology](docs/evaluation/evaluation-methodology.md) · [Analytics metric dictionary](docs/analytics-metric-dictionary.md) · [Roadmap](docs/roadmap.md)

---

## Approved Technology Stack

- **Frontend (`apps/web`)**: Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, shadcn/ui, Lucide React, React Hook Form, Zod, TanStack Query, TanStack Table, Recharts, Sonner, Class Variance Authority, `clsx`, `tailwind-merge`, `date-fns`.
- **Backend (`apps/api`)**: Node.js 22 LTS, Express 5, TypeScript (strict), Prisma ORM, Zod, Helmet, CORS, REST API (`/api/v1`).
- **Intelligence Service (`apps/intelligence`)**: Python, FastAPI, Uvicorn, Pydantic, scikit-learn, sentence-transformers, NumPy, Pandas, pytest.
- **Database & Infrastructure**: PostgreSQL 16 with `pgvector`, Docker Compose v2, pnpm workspaces, Git/GitHub.

---

## Architecture

Responsibilities are strictly separated across three independently runnable applications:

```text
Next.js (apps/web :3000)
   |
   | REST API (/api/v1)
   v
Express (apps/api :4000)
   |
   |--- PostgreSQL + pgvector (:5432)
   |
   |--- Python FastAPI (apps/intelligence :8000)
```

- **Next.js** handles public pages, authentication UI, staff portal, and administrator portal. It communicates exclusively with Express and never accesses PostgreSQL or FastAPI directly.
- **Express** owns authentication, authorization, validation, business logic, Prisma database access, and orchestration with FastAPI.
- **FastAPI** handles research intelligence processing (classification, keyword extraction, embeddings, semantic search, collaborator recommendations) without automatically downloading ML models on startup.
- **PostgreSQL + pgvector** stores relational institutional data and 384-dimensional research embeddings.

---

## Folder Structure

```text
aspras/
├── apps/
│   ├── web/              # Next.js App Router frontend (26 approved MVP routes)
│   ├── api/              # Express + TypeScript + Prisma backend
│   └── intelligence/     # Python FastAPI intelligence service
├── database/
│   └── init.sql          # Enables pgvector extension on fresh container init
├── docs/
│   ├── academic-profile.md
│   ├── academic-staff-management.md
│   ├── api-reference.md
│   ├── application-layouts.md
│   ├── architecture.md
│   ├── authentication.md
│   ├── component-library.md
│   ├── database-schema.md
│   ├── design-system.md
│   ├── development-progress.md
│   ├── intelligent-academic-staff-search.md
│   ├── intelligent-collaborator-recommendations.md
│   ├── intelligent-research-classification.md
│   ├── intelligent-research-engine.md
│   ├── organization-management.md
│   ├── product-alignment-audit.md
│   ├── product-definition.md
│   ├── public-academic-staff-directory.md
│   ├── public-homepage.md
│   ├── public-research-publication-directory.md
│   ├── publication-management.md
│   ├── roadmap.md
│   └── routes.md
├── scripts/
│   ├── setup.sh          # Idempotent environment setup script (macOS)
│   └── dev.sh            # Starts Web, API, and Intelligence with clean shutdown
├── docker-compose.yml    # Local PostgreSQL 16 + pgvector service
├── pnpm-workspace.yaml   # JavaScript workspace configuration (apps/web, apps/api)
├── pnpm-lock.yaml        # Locked JS dependency graph
├── .env.example          # Root environment variable template
└── package.json          # Root orchestration scripts
```

---

## Prerequisites (macOS)

- **Node.js**: 22 LTS (`>= 22.12`)
- **pnpm**: 12.25.1 (matches the API container)
- **Python**: 3.11 or 3.12 recommended (for full ML dependency compatibility)
- **Docker Desktop**: with Docker Compose v2 (`docker compose`)
- **Git**: 2.x

---

## Installation

From the repository root:

```bash
bash scripts/setup.sh
```

The setup script is safe to rerun and will:
1. Verify local prerequisites (`node`, `pnpm`, `python3`, `docker`).
2. Create any missing local `.env` files from `.env.example` templates without overwriting existing ones.
3. Install JavaScript workspace dependencies via `pnpm install`.
4. Generate the Prisma client (`pnpm db:generate`).
5. Create `apps/intelligence/.venv` (if missing) and install Python dependencies.

To install only lightweight core Python dependencies during initial UI/API work:

```bash
INTELLIGENCE_REQUIREMENTS=apps/intelligence/requirements-core.txt bash scripts/setup.sh
```

---

## Environment Variables

Committed templates exist at:

- `.env.example` (Docker Compose & shared local defaults)
- `apps/web/.env.example` (`NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`)
- `apps/api/.env.example` (`NODE_ENV`, `PORT`, `WEB_ORIGIN`, `CORS_ALLOWED_ORIGINS`, `DATABASE_URL`, `INTELLIGENCE_URL`, `INTELLIGENCE_TIMEOUT_MS`)
- `apps/intelligence/.env.example` (`APP_ENV`, `HOST`, `PORT`, `MODEL_NAME`)

Never commit local `.env` files or expose server-only credentials via `NEXT_PUBLIC_` variables.

---

## Database Initialization

Ensure Docker Desktop is running, then from the project root:

```bash
pnpm db:up
```

Verify the database container is healthy:

```bash
docker compose ps
```

Apply the committed Prisma migrations, including the `pgvector` foundations:

```bash
pnpm db:deploy
```

Additional database commands:

```bash
pnpm db:validate   # Validate Prisma schema
pnpm db:generate   # Regenerate Prisma client
pnpm db:migrate    # Apply migrations in development
pnpm db:deploy     # Apply committed migrations without creating new ones
pnpm db:status     # Inspect migration status
pnpm db:seed         # Seed fictional development data (idempotent)
pnpm db:studio       # Open Prisma Studio (local dev only)
pnpm db:down         # Stop containers (preserves the postgres_data Docker volume)
pnpm admin:create    # Interactively create an initial active ADMIN account
pnpm dev:invite-staff # Generate a dev activation email for a fictional invited staff account
pnpm auth:cleanup    # Purge expired/revoked sessions and expired/consumed tokens
```

---

## Running the Applications

From the repository root:

```bash
# Start Next.js and Express together
pnpm dev

# Start services individually
pnpm dev:web
pnpm dev:api
pnpm dev:intelligence

# Start all three services together (Next.js + Express + FastAPI)
pnpm dev:all
```

---

## Testing & Quality Checks

```bash
pnpm typecheck          # TypeScript strict checks across web and api
pnpm lint               # ESLint across web and api
pnpm build              # Production builds for web and api
pnpm test               # Web unit/security, Express API, and FastAPI pytest suites
pnpm test:security      # Role-matrix, CSRF, mass-assignment & open-redirect tests
pnpm test:coverage      # Node V8 code coverage across @aspras/api unit/security suites
pnpm test:e2e           # Real Chrome E2E, WCAG 2.2 AA axe-core & 375–1440px responsive checks
pnpm evaluate:all       # Smoke check + Experiments A–D with SHA-256 manifests
pnpm benchmark          # FastAPI timings, 10-rep API latencies, load test & EXPLAIN plans
pnpm audit --prod       # Production runtime dependency audit
```

Use a dedicated `*_test` PostgreSQL database with pgvector for integration tests, browser tests, and the benchmark. Export `TEST_DATABASE_URL` in your shell before running these commands. Leave regular development database credentials in their service environment files.

```bash
DATABASE_URL="$TEST_DATABASE_URL" pnpm db:deploy
pnpm test:integration
API_INTERNAL_URL=http://127.0.0.1:4400 NEXT_PUBLIC_API_URL=/api/v1 pnpm build
pnpm test:e2e
pnpm benchmark
```

Browser tests use the production Next.js build and separate loopback ports (3300 for web, 4400 for API, and 8800 for intelligence). Set `E2E_WEB_PORT`, `E2E_API_PORT`, or `E2E_INTELLIGENCE_PORT` to choose other free ports. Rebuild with the corresponding `API_INTERNAL_URL` after changing the API port. The browser test uses installed Google Chrome on macOS, the executable at `E2E_CHROME_PATH`, or Playwright-managed Chromium. The browser and benchmark reports are written to the ignored `apps/intelligence/evaluation/results/` directory.

Verify live endpoints:

```bash
curl http://localhost:4000/api/v1/health
curl http://localhost:4000/api/v1/ready
curl http://127.0.0.1:8000/health
```

`GET /api/v1/ready` returns **HTTP 200** only when both PostgreSQL and FastAPI are reachable; otherwise it returns **HTTP 503** with per-dependency status.

---

## Local Service URLs

| Service | URL | Notes |
| --- | --- | --- |
| Next.js Frontend | `http://localhost:3000` | Public site, `/login`, `/dashboard`, `/admin` |
| Express API Base | `http://localhost:4000/api/v1` | REST API v1 |
| Express Health | `http://localhost:4000/api/v1/health` | Process liveness check |
| Express Readiness | `http://localhost:4000/api/v1/ready` | PostgreSQL + FastAPI connectivity |
| FastAPI Intelligence | `http://127.0.0.1:8000` | Internal intelligence service |
| FastAPI Health | `http://127.0.0.1:8000/health` | Service liveness (`model_loaded: false`) |
| FastAPI OpenAPI Docs | `http://127.0.0.1:8000/docs` | Swagger UI |
| PostgreSQL + pgvector | `localhost:5432` | Managed via Docker Compose |

---

## Troubleshooting

- **Docker command not found / daemon not running**: Install [Docker Desktop for Mac](https://www.docker.com/products/docker-desktop/), launch the application, and wait until the whale icon reports Docker is running before executing `pnpm db:up`.
- **Python 3.9 vs 3.11/3.12**: macOS ships with Python 3.9 by default. For full ML dependency compatibility (`sentence-transformers`, newer `torch`/`scikit-learn` wheels), install Python 3.11 or 3.12 (e.g., via Homebrew `brew install python@3.12` or python.org), remove `apps/intelligence/.venv`, and rerun `PYTHON_BIN=python3.12 bash scripts/setup.sh`.
- **Port already in use**: Check processes occupying ports `3000`, `4000`, `5432`, or `8000` using `lsof -i :PORT` and adjust local `.env` values if needed.
- **`GET /api/v1/ready` returns 503**: Expected if either PostgreSQL (`pnpm db:up`) or FastAPI (`pnpm dev:intelligence`) is not currently running. Inspect the `checks` field in the JSON response to see which dependency is down.

---

## Implementation Notes (Phase 00)

- Preserved the provisional blue/slate palette in `apps/web/src/app/globals.css` and expanded semantic tokens (state foregrounds, shadows, monospace font) ahead of Phase 01 visual design.
- Added foundational shadcn/ui primitives (`Button`, `Input`, `Textarea`, `Select`, `Card`, `Badge`, `Label`, `Avatar`, `Skeleton`, `Dialog`, `Table`, `Tabs`, `Tooltip`) and Sonner `<Toaster />`.
- Added expressive dashboards and analytics across `/dashboard`, `/dashboard/analytics`, `/admin`, and `/admin/analytics` backed by PostgreSQL `RepeatableRead` aggregations, a centralized [analytics metric dictionary](docs/analytics-metric-dictionary.md), and formula-safe RFC 4180 CSV exports (Phase 17).
- Preserved the 16-migration PostgreSQL + `pgvector` schema and Express 5 / Next.js App Router / FastAPI three-tier architecture.
- Added Express foundational middleware (request logging, Zod request validation, centralized error handling, standardized responses, multi-origin CORS) and ESLint configs for both `@aspras/web` and `@aspras/api`.
