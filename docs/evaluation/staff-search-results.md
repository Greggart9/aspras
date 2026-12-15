# Experiment C: Academic Staff and Expertise Search Results

Source artifacts:
- `apps/intelligence/evaluation/staff-search/results/phase18-staff-search-results.json`
- `apps/intelligence/evaluation/staff-search/results/phase18-staff-search-ablation.csv`

## 1. Experimental Design (`16` Profiles, `19` Queries)

Partitioned the 19-query benchmark deterministically into **stratified `dev` (`8` queries)** and **held-out (`11` queries)** sets (including `2` explicit out-of-domain `no_match` queries). Profiles include **`5` cold-start staff with `0` verified publications**.

Methods compared:
1. `conventional`: Faithful replica of Express Phase 11 AND-token + field-weighted scoring.
2. `profileSemantic`: Cosine similarity against privacy-safe `ACADEMIC_PROFILE` embeddings (`threshold = 0.25`).
3. `researchSemantic`: Cosine similarity against `STAFF_RESEARCH_EXPERTISE` embeddings (`0.7` pubs + `0.3` declared interests, `threshold = 0.25`).
4. `hybrid`: Weighted RRF (`k = 60`, `0.50 profile + 0.25 research + 0.25 conventional`) with exact normalized full-name priority.

## 2. Held-Out Split Results (`n = 11`, Frozen Weights)

| Method | Precision@5 | Recall@5 | MRR | nDCG@5 | Hit@5 | No-Match Accuracy |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `conventional` | `0.0800` | `0.4000` | `0.4000` | `0.4000` | `0.4000` | `1.0000` |
| `profileSemantic` | `0.2000` | `0.9000` | `0.9000` | `0.8968` | `0.9000` | `1.0000` |
| `researchSemantic` | `0.1600` | `0.7000` | `0.7000` | `0.6917` | `0.7000` | `1.0000` |
| **`hybrid` (Production)** | **0.2200** | **1.0000** | **1.0000** | **0.9968** | **1.0000** | **1.0000** |

*Full 19-query overall metrics: `hybrid` MRR **`1.0000`**, nDCG@5 **`0.9933`**, Recall@5 **`1.0000`** vs `conventional` MRR **`0.4706`**, `profileSemantic` MRR **`0.8824`**, `researchSemantic` MRR **`0.6471`**.*

## 3. Dev-Split Weight Sensitivity Sweep (`devPositiveCount = 7`)

| Weights `(profile, research, conventional)` | Dev MRR | Dev nDCG@5 |
| :--- | :---: | :---: |
| **`(0.50, 0.25, 0.25)` (Production)** | **1.0000** | **0.9882** |
| `(0.60, 0.20, 0.20)` | `1.0000` | `0.9882` |
| `(0.40, 0.40, 0.20)` | `0.9286` | `0.9355` |
| `(0.34, 0.33, 0.33)` | `1.0000` | `0.9882` |

Over-weighting `researchSemantic` relative to `profileSemantic` (`0.40 / 0.40`) degraded dev MRR (`1.0000` -> `0.9286`), empirically supporting keeping `profile` as the primary (`0.50`) semantic signal.

## 4. Query-Category Breakdown (MRR Across All Queries)

| Query Category | `conventional` | `profileSemantic` | `researchSemantic` | `hybrid` |
| :--- | :---: | :---: | :---: | :---: |
| Known Person (`q-01, q-02`) | `1.0000` | `0.0000` | `0.0000` | **1.0000** |
| Conventional Keyword (`q-03, q-04`) | `1.0000` | `1.0000` | `1.0000` | **1.0000** |
| Semantic & Interdisciplinary (`q-05, q-06, q-12, q-13`) | `0.0000` | `1.0000` | `1.0000` | **1.0000** |
| Cold-Start / Teaching / Experience (`q-07, q-08, q-10, q-14, q-15`) | `0.4000` | `1.0000` | `0.2000` | **1.0000** |
| Structured Filter (`q-18, q-19`) | `0.5000` | `1.0000` | `1.0000` | **1.0000** |

*Why Hybrid Beats Every Individual Signal*: Because semantic embeddings intentionally omit staff names and identifiers for privacy protection, pure semantic modes score `0.0000` MRR on exact person lookups (`knownPerson`), whereas pure `conventional` scores `0.0000` MRR on semantic paraphrases (`"protecting hospital computer networks from ransomware"`). Hybrid RRF preserves **1.0000 MRR on both**, as well as on zero-publication cold-start profiles.
