# ASPRAS Intelligence Evaluation Foundation (Phase 13)

This directory contains the reproducible academic-domain semantic smoke-test dataset and runner used to verify genuine local Sentence Transformer embeddings during Phase 13.

## Files

- `smoke-cases.json`: Fictional academic-domain triples (`anchor`, `related`, `unrelated`) covering Software Engineering, Education, Renewable Energy, Public Health, Environmental Science, and a zero-publication Academic Staff Profiling cold-start case.
- `run_embedding_smoke_test.py`: Generates genuine embeddings via the configured pretrained model (`sentence-transformers/all-MiniLM-L6-v2`), records observed cosine similarities, measures cold/warm/long-text/batch latencies, and writes `results/latest-smoke-report.json`.

## Scope Notice

These smoke tests verify model sanity and pipeline correctness only. They are **not** a formal information retrieval accuracy benchmark (`Precision@K`, `Recall@K`, `MRR`), which belongs to **Phase 18**.

## Running

```bash
pnpm intelligence:smoke
```
