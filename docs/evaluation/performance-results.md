# ASPRAS Phase 18 Empirical Performance & Load Test Results

Source artifact: `apps/intelligence/evaluation/results/phase18-performance.json` (executed via `pnpm benchmark` on Apple Silicon macOS arm64, Node.js `v22.14.0`, PostgreSQL 16 + `pgvector` on `aspras_test`, local FastAPI with cached `all-MiniLM-L6-v2` on CPU).

## 1. Python FastAPI Intelligence Service Timings

| Operation | Sample Size | Min (ms) | Median (ms) | Mean (ms) | p95 (ms) | Max (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Service boot to `/health` ready | 1 | — | — | `3658.95` | — | — |
| Cold first `/internal/v1/embeddings` (incl. lazy model load) | 1 | — | — | `101.96` | — | — |
| Warm single `/internal/v1/embeddings` | 10 reps | `8.32` | `8.73` | `8.97` | `9.34` | `11.00` |
| Warm batch `/internal/v1/embeddings/batch` (`8` items) | 5 reps | `16.55` | `16.84` | `17.50` | `16.84` | `20.53` |
| Warm vector classification `/internal/v1/classification` | 5 reps | `1.12` | `1.16` | `1.74` | `1.22` | `4.07` |
| Warm MMR keyword extraction `/internal/v1/keywords/extract` | 5 reps | `46.96` | `47.18` | `48.04` | `48.79` | `50.32` |

## 2. Express REST API Warm Endpoint Latencies (`10` Repetitions, HTTP `200`)

| Endpoint | Min (ms) | Median (ms) | Mean (ms) | p95 (ms) | Max (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `GET /api/v1/health` | `0.37` | `0.60` | `0.54` | `0.71` | `0.74` |
| `GET /api/v1/public/home` | `3.73` | `5.16` | `4.97` | `5.70` | `7.28` |
| `GET /api/v1/public/staff` (conventional browse) | `2.31` | `2.89` | `2.79` | `3.14` | `3.20` |
| `GET /api/v1/public/staff?q=machine+learning&mode=intelligent` | `15.96` | `18.88` | `18.89` | `20.97` | `21.18` |
| `GET /api/v1/public/publications` | `2.28` | `2.37` | `2.45` | `2.62` | `3.10` |
| `GET /api/v1/auth/me` (staff session) | `0.99` | `1.09` | `1.11` | `1.21` | `1.27` |
| `GET /api/v1/staff/me/collaborators` | `6.51` | `7.24` | `7.85` | `10.02` | `10.86` |
| `GET /api/v1/staff/me/analytics` | `3.22` | `3.84` | `3.66` | `3.96` | `4.38` |
| `GET /api/v1/staff` (admin) | `2.33` | `2.56` | `2.54` | `2.74` | `3.01` |
| `GET /api/v1/departments` (admin) | `1.94` | `2.11` | `2.16` | `2.41` | `2.43` |
| `GET /api/v1/admin/analytics/staff` | `3.35` | `3.68` | `3.69` | `4.16` | `4.29` |
| `GET /api/v1/admin/analytics/research` | `3.72` | `4.09` | `4.17` | `4.65` | `5.03` |

## 3. Controlled Concurrency Load Tests (`1`, `5`, `10` Concurrent Workers — `0` Errors)

| Endpoint | Concurrency | Requests | Errors | Throughput (req/s) | Median (ms) | p95 (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `/api/v1/public/home` | `1` | `6` | `0` | `286.54` | `3.26` | `3.42` |
| `/api/v1/public/home` | `5` | `30` | `0` | `491.04` | `8.14` | `22.96` |
| `/api/v1/public/home` | `10` | `60` | `0` | `778.49` | `12.64` | `17.41` |
| `.../public/staff?q=machine+learning&mode=intelligent` | `1` | `6` | `0` | `63.19` | `15.89` | `15.91` |
| `.../public/staff?q=machine+learning&mode=intelligent` | `5` | `30` | `0` | `147.34` | `32.54` | `41.12` |
| `.../public/staff?q=machine+learning&mode=intelligent` | `10` | `60` | `0` | `153.05` | `64.80` | `100.87` |
| `/api/v1/admin/analytics/staff` | `1` | `6` | `0` | `275.71` | `3.57` | `3.76` |
| `/api/v1/admin/analytics/staff` | `5` | `30` | `0` | `768.59` | `6.00` | `9.31` |
| `/api/v1/admin/analytics/staff` | `10` | `60` | `0` | `1160.24` | `8.74` | `10.25` |

## 4. PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` Summary

| Query | Planning Time (ms) | Execution Time (ms) | Shared Hit / Read |
| :--- | :---: | :---: | :---: |
| `public_staff_directory_eligible` | `0.520` | `0.047` | `14` / `0` |
| `pgvector_staff_profile_cosine_distance` | `0.345` | `0.076` | `55` / `0` |
| `verified_publications_listing` | `0.048` | `0.028` | `12` / `0` |
| `institutional_analytics_department_breakdown` | `0.084` | `0.049` | `6` / `0` |

## 5. Bottleneck & Scaling Observations

- Pure DB-backed routes (`public/home`, `admin/analytics/staff`) scale cleanly to `778–1160 req/s` under `10` concurrent workers (`p95 <= 17.41ms`).
- Intelligent search saturates a single local CPU `uvicorn` worker around `~150 req/s` (`p95 = 100.87ms` at `10` workers) because each un-cached search encodes the natural-language query via PyTorch MiniLM on CPU.
- For large multi-thousand-staff institutional deployments, adding a PostgreSQL `hnsw` vector index on `research_embeddings.vector` and multi-worker `uvicorn` / query-embedding caching are direct Phase 19/post-MVP scaling levers.
