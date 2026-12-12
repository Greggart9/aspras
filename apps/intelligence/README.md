# ASPRAS Intelligence Service (`apps/intelligence`)

Internal Python FastAPI intelligence engine powering text preprocessing, token-aware chunking, pretrained `sentence-transformers/all-MiniLM-L6-v2` (384-d) embeddings, L2 normalization, cosine similarity, validated vector aggregation, multi-label semantic research classification (`/internal/v1/classification`), and KeyBERT+MMR extractive keyword generation (`/internal/v1/keywords/extract`).

Only the Express backend (`apps/api`) communicates with this service using the shared `X-Internal-Secret` header. It never accesses PostgreSQL directly and is never exposed to browsers.

## Setup & Commands (from repo root)

```bash
pnpm intelligence:prepare-model   # Download & verify safetensors MiniLM weights locally
pnpm dev:intelligence             # Start FastAPI on http://127.0.0.1:8000
pnpm test:intelligence            # Run pytest (unit, FastAPI integration, and real model tests)
pnpm intelligence:smoke            # Run 6-domain semantic smoke suite + local latency report
pnpm intelligence:eval:staff-search  # Run Phase 15 pilot staff-search retrieval evaluation (Conventional vs Semantic vs Hybrid)
pnpm intelligence:eval:collaborators # Run Phase 16 pilot collaborator recommendation evaluation
```

See [docs/intelligent-research-engine.md](../../docs/intelligent-research-engine.md), [docs/intelligent-research-classification.md](../../docs/intelligent-research-classification.md), [docs/intelligent-academic-staff-search.md](../../docs/intelligent-academic-staff-search.md), and [docs/intelligent-collaborator-recommendations.md](../../docs/intelligent-collaborator-recommendations.md) for architecture, endpoint contracts, evaluations, and operational guidelines.
