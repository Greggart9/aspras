# ASPRAS — Intelligent Academic Staff Profiling and Research Analytics System

ASPRAS (**Development of an Intelligent-based University Academic Staff Profiling and Research Analytics System**) is a single-university academic platform designed around three pillars: **(1) Academic Staff Profiling** (primary foundation), **(2) Research and Research Analytics** (enriching scholarly contributions), and **(3) Intelligence** (planned natural-language staff discovery, semantic expertise search, classification, and collaborator recommendations).

> **Current status — Phase 16: Intelligent Research Collaborator Recommendations (complete; hybrid content-based collaborator recommendations on `/api/v1/staff/me/collaborators*` with exact stored `pgvector` retrieval, Jaccard overlap, verified co-authorship integrity, cold-start & private-subject fallback, `/dashboard/collaborators` + `/dashboard` 3-card preview, pilot eval Hybrid Precision@5 `0.4400` / Recall@5 `0.8500` / MRR `0.9500` / nDCG@5 `0.8458` / Cross-Faculty MRR `1.0000` vs Conventional MRR `0.2000`, 19/19 Python `pytest`, 73/73 API tests, 16/16 live PostgreSQL `test:db`, live FastAPI+MiniLM E2E Journeys A–J, 8/8 web tests, and production builds passing; interactive Chrome E2E pending).** The monorepo delivers the staff-first public portal (`/`, `/staff` with Standard & Intelligent search, `/staff/[id]` with publication-derived research areas, `/publications`, `/publications/[id]` with confirmed research areas & extracted keywords), authenticated staff/admin workspaces including `/dashboard/collaborators`, `/dashboard` collaborator preview, `/admin/settings` Research Taxonomy management, and `/admin/publications/[id]` human-in-the-loop classification review, plus the Python FastAPI + PostgreSQL `pgvector` intelligence engine. [Intelligent collaborator recommendations](docs/intelligent-collaborator-recommendations.md) · [Intelligent academic staff search](docs/intelligent-academic-staff-search.md) · [Intelligent research classification](docs/intelligent-research-classification.md) · [Intelligent research engine](docs/intelligent-research-engine.md) · [Public research publication directory](docs/public-research-publication-directory.md) · [Public academic staff directory](docs/public-academic-staff-directory.md) · [Product definition](docs/product-definition.md) · [Product alignment audit](docs/product-alignment-audit.md) · [Development progress](docs/development-progress.md) · [Public homepage](docs/public-homepage.md) · [Academic profile](docs/academic-profile.md) · [Publication management](docs/publication-management.md) · [Academic staff management](docs/academic-staff-management.md) · [Organization management](docs/organization-management.md) · [Authentication](docs/authentication.md) · [Database schema](docs/database-schema.md) · [API reference](docs/api-reference.md) · [Roadmap](docs/roadmap.md)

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
- **pnpm**: 10+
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

Apply the baseline Prisma migration (creates all 12 core tables and enables `pgvector`):

```bash
pnpm db:migrate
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
pnpm typecheck     # TypeScript strict checks across web and api
pnpm lint          # ESLint across web and api
pnpm build         # Production builds for web and api
pnpm test          # Web navigation, Express API, and FastAPI tests
```

For PostgreSQL integration tests, apply the migrations to a dedicated `*_test` database and set `TEST_DATABASE_URL` when running `pnpm test`. The API's `test:db` command runs the database suite by itself and requires that URL.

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
- Preserved the 12-entity Prisma schema (`User`, `AcademicStaff`, `Faculty`, `Department`, `Qualification`, `Publication`, `PublicationAuthor`, `ResearchArea`, `PublicationResearchArea`, `StaffResearchInterest`, `ResearchEmbedding`, `PublicationReview`) with many-to-many staff authorship and `vector(384)`.
- Added Express foundational middleware (request logging, Zod request validation, centralized error handling, standardized responses, multi-origin CORS) and ESLint configs for both `@aspras/web` and `@aspras/api`.
