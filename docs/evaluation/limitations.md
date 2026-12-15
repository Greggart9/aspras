# ASPRAS Phase 18 Limitations, Validity Threats & Scope Boundaries

1. **Synthetic / Fictional Evaluation Datasets (Internal Validity)**:
   - All offline datasets (`Experiments A–D`, checked in `apps/intelligence/evaluation/dataset-manifests.json`) are synthetic, fictional academic profiles, queries, and relevance judgments created during development. They validate retrieval, ranking, normalization, and threshold mechanics cleanly, but do not replace independent multi-annotator university faculty benchmarks.
2. **Small Corpus & Query Sample Sizes (External Validity)**:
   - Evaluation sample sizes are modest (`12` classification docs across `9` categories, `4` keyword abstracts, `16` staff profiles, `19` queries, `10` collaborator subjects). Statistical confidence intervals over hundreds of real faculty profiles remain unmeasured.
3. **Interdisciplinary Secondary-Label Recall in Zero-Shot Classification (`Experiment A`)**:
   - At `threshold = 0.30`, `all-MiniLM-L6-v2` missed secondary `artificial-intelligence` labels (`3/3` FN) on multi-domain papers where application terminology outweighed methodology keywords. Human administrative review remains mandatory before any suggested area becomes authoritative.
4. **N-Gram Boundary Noise in Extractive Keywords (`Experiment B`)**:
   - While MMR (`λ = 0.7`) reduced pairwise redundancy by 78.8%, pure n-gram candidate windows can emit prepositional fragments (e.g., `"applications against credential"`). Syntactic chunking/POS filtering or human confirmation mitigates this in production workflows.
5. **Human Usability Study Pending (`0` Participants Collected)**:
   - Full study protocols, consent forms, task scenarios, and SUS instruments are ready in `docs/evaluation/usability/`, with `0` human participants recruited or tested to date. System Usability Scale (SUS) scores and moderated task completion times cannot yet be reported.
6. **Python Supply-Chain Scanner Gap**:
   - `pip-audit` is not installed inside `apps/intelligence/.venv`; Python transitive packages (`torch 2.8.0`, `fastapi 0.128.8`, `sentence-transformers 5.1.2`, `scikit-learn 1.6.1`) should be scanned via `pip-audit` once networked CI/CD or pre-deployment checks run in Phase 19.
7. **Benchmark Scale vs. Institutional Production Scale**:
   - Local `EXPLAIN (ANALYZE, BUFFERS)` latencies (`< 0.1ms`) reflect development dataset sizes cached in shared PostgreSQL buffers. At thousands of embeddings, adding `pgvector` `hnsw` indexes and multi-worker FastAPI deployment should be evaluated.
8. **Single-University & Non-Evaluative Design Guardrail**:
   - ASPRAS does not compute h-index, promotion rankings, or researcher performance scores, intentionally scoping analytics to transparent institutional visibility, completeness, and research participation.
