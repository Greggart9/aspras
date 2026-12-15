# ASPRAS Phase 18 Intelligence & Retrieval Evaluation Methodology

## 1. Research Framing

ASPRAS addresses **Development of an Intelligent-based University Academic Staff Profiling and Research Analytics System**. Accordingly, offline evaluation measures intelligence across **four distinct experimental tasks** (`Experiments A–D`), anchored on `AcademicStaff` discovery as well as research enrichment:

- **Experiment A (Multi-Label Research Classification)**: Semantic cosine-similarity classification against taxonomy descriptions vs. deterministic lexical alias matching.
- **Experiment B (Extractive Research Keyword Generation)**: TF-IDF baseline vs. dense embedding similarity vs. embedding + Maximal Marginal Relevance (`lambda = 0.7`) diversification.
- **Experiment C (Academic Staff & Expertise Search)**: Conventional multi-field AND-token search vs. profile-semantic, research-semantic, and weighted Reciprocal Rank Fusion (`RRF_K = 60`, weights `0.50 / 0.25 / 0.25` plus exact-name priority).
- **Experiment D (Research Collaborator Recommendations)**: Same-unit organizational heuristic vs. conventional Jaccard metadata overlap vs. profile-semantic, research-semantic, and hybrid content-based recommendation ranking (`0.40 research + 0.30 profile + 0.20 declared + 0.10 confirmed`).

## 2. Reproducibility Controls

- **Model**: Local pretrained `sentence-transformers/all-MiniLM-L6-v2` pinned to Hugging Face commit revision `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`, 384-dimensional L2-normalized embeddings, max sequence length `256` tokens, executed offline on Apple Silicon CPU (`INTELLIGENCE_LOCAL_FILES_ONLY=true`).
- **Validation vs. Held-Out Discipline**: Hyperparameters (`threshold = 0.30` in Experiment A; `WEIGHTS = {profile: 0.50, research: 0.25, conventional: 0.25}` in Experiment C) are tuned exclusively on `validation` / `dev` splits and frozen prior to held-out evaluation.
- **Provenance & Integrity**: Every dataset file is checksummed (`SHA-256`) in `apps/intelligence/evaluation/dataset-manifests.json` and orchestrated deterministically via `pnpm evaluate:all` (`apps/intelligence/evaluation/run_all.py`).

## 3. Epistemic Boundaries

All offline datasets evaluated in Phase 18 are **synthetic, fictional academic-domain datasets** authored during development to validate pipeline mechanics and relative behavior against baselines. Independent multi-annotator faculty ground truth and live institutional validation remain pending.
