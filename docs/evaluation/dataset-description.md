# ASPRAS Phase 18 Benchmark Dataset Descriptions & Checksums

Manifest source: `apps/intelligence/evaluation/dataset-manifests.json` (generated automatically by `apps/intelligence/evaluation/run_all.py`).

**Provenance Notice**: All five datasets below are deterministic, **synthetic, fictional developer-curated** academic-domain datasets. They contain zero real personal data and do not substitute for independent faculty/expert annotation.

| Experiment | Dataset Files | Version | Size & Split | SHA-256 Checksum |
| :--- | :--- | :--- | :--- | :--- |
| Embedding Sanity Smoke Check | `smoke-cases.json` | pilot | `6` domain triples (incl. 1 cold-start) | `1afd3038ce6cc7ab8a907622f45ad686ad14eb61ee3a3a29b165b98e36ccb019` |
| Exp A — Classification | `classification/dataset.json` | `pilot-v1` | `9` classes; `12` docs (`4` validation, `8` held-out) | `c257c05a3a685eb73a1d9b795e4c99a28aba9f5eba24f8b112bf6639bc2bf1af` |
| Exp B — Keyword Extraction | `keywords/dataset.json` | `pilot-keywords-v1` | `4` academic abstracts with reference phrases | `3140f546e4e2e8cbb08d371f5c709ee618a53d2eeffb994aa8373a78c9c3a2a5` |
| Exp C — Staff Search | `staff-search/profiles.json` | `phase15-pilot-v1` | `16` fictional staff (`5` cold-start `0`-pub) | `fabab7f2456577cd04d49f240eb695435ac4b8fdedf7eba4f86dfd4dc5f28bf2` |
| Exp C — Staff Search | `staff-search/queries.json` | `phase15-pilot-v1` | `19` queries (`8` stratified dev, `11` held-out) | `c690c2907e4b52bd55851a1469c880191adb4e240eeda2be8ffe9e46f9e305da` |
| Exp C — Staff Search | `staff-search/relevance-judgments.json` | `phase15-pilot-v1` | 4-point graded relevance (`0–3`) across 19 queries | `cd633daa98e5542b59006004fd2a5be39cd7f85221a399ea9b36f2ba4762c9d6` |
| Exp D — Collaborators | `collaborators/subjects.json` | `phase16-pilot-v1` | `10` subjects (`3` cold-start `0`-pub), `1` co-authorship | `525885eec4d69e5b9b34dd0ce1b0ebcc81ed5e265298f8ef3a3e5effd00b7f45` |
| Exp D — Collaborators | `collaborators/candidate-relevance.json` | `phase16-pilot-v1` | 4-point graded relevance (`0–3`) across 10 subjects | `8f5fa9e8f4b2d85c0f2f4149effa70a03f8aa5892efe14bec27695d62a2d6a60` |

### Embedding Smoke Check Verification

All `6/6` smoke triples (`software-engineering-mobile-security`, `education-curriculum-pedagogy`, `renewable-energy-systems`, `public-health-epidemiology`, `environmental-science`, and `cold-start-academic-profile`) passed (`related > unrelated` cosine similarity margin), confirming active semantic separation on cached `all-MiniLM-L6-v2` (dimension `384`, normalized vectors).
