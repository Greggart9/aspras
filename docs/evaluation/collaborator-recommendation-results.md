# Experiment D: Intelligent Research Collaborator Recommendation Results

Source artifacts:
- `apps/intelligence/evaluation/collaborators/results/phase18-collaborators-results.json`
- `apps/intelligence/evaluation/collaborators/results/phase18-collaborators-ablation.csv`

## 1. Experimental Design (`16` Profiles, `10` Evaluation Subjects)

Evaluated `5` recommendation strategies across `10` synthetic academic staff subjects (including `3` zero-publication cold-start subjects) over the 16-profile fictional university corpus:
1. `sameUnitBaseline`: Heuristic preferring colleagues in the same department (`score=2`) or faculty (`score=1`).
2. `conventional`: Jaccard overlap across declared interests (`0.45`), specializations (`0.35`), and confirmed research areas (`0.20`), `minConventionalScore = 0.15`.
3. `profileSemantic`: Cosine similarity over `ACADEMIC_PROFILE` embeddings (`threshold = 0.25`).
4. `researchSemantic`: Cosine similarity over `STAFF_RESEARCH_EXPERTISE` embeddings (`threshold = 0.25`).
5. `hybrid`: Weighted available-signal blend (`0.40 research + 0.30 profile + 0.20 declared + 0.10 confirmed`, preserving known zeros, `minCombinedScore = 0.22`).

## 2. Five-Method Ablation Results

| Method | Precision@5 | Recall@5 | MRR | nDCG@5 | Hit@5 | Subject Coverage | Cold-Start MRR | Cross-Dept MRR | Cross-Faculty MRR |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `sameUnitBaseline` | `0.2800` | `0.6083` | `0.7833` | `0.6290` | `0.9000` | `1.0000` | `1.0000` | `0.7833` | `0.0000` |
| `conventional` | `0.0400` | `0.0750` | `0.2000` | `0.1280` | `0.2000` | `0.2000` | `0.0000` | `0.1000` | `0.1429` |
| `profileSemantic` | `0.4200` | `0.8250` | **0.9500** | `0.8037` | **1.0000** | **1.0000** | **1.0000** | **0.9333** | `0.8810` |
| `researchSemantic` | `0.2400` | `0.4083` | `0.6000` | `0.4699` | `0.6000` | `0.7000` | `0.0000` | `0.5000` | `0.7143` |
| **`hybrid` (Production)** | **0.4400** | **0.8500** | **0.9500** | **0.8458** | **1.0000** | **1.0000** | **1.0000** | `0.8500` | **1.0000** |

*Published subject MRR: `hybrid` `0.9286`, `profileSemantic` `0.9286`, `researchSemantic` `0.8571`, `sameUnitBaseline` `0.6905`, `conventional` `0.2857`. Candidate catalog coverage at top-5: `hybrid` `0.9375` (`15/16` profiles).*

## 3. Threshold Sensitivity Sweep (`minCombinedScore`)

| `minCombinedScore` | Precision@5 | MRR | Subject Coverage |
| :---: | :---: | :---: | :---: |
| `0.18` | `0.4400` | `0.9500` | `1.0000` |
| **`0.22` (Production)** | **0.4400** | **0.9500** | **1.0000** |
| `0.28` | `0.3600` | `0.9500` | `1.0000` |
| `0.35` | `0.2000` | `0.6000` | `0.6000` |

*Key Findings*:
- Pure metadata overlap (`conventional`) fails sharply on terminology mismatch (`MRR = 0.2000`, `subjectCoverage = 0.2000`, `0.0000` on cold-start staff), whereas same-department/faculty heuristics completely miss interdisciplinary collaborators across faculties (`crossFacultyMrr = 0.0000`).
- Hybrid semantic + structured scoring preserves `1.0000` cold-start MRR and achieves `1.0000` cross-faculty discovery MRR alongside best overall `nDCG@5 (0.8458)` and `Precision@5 (0.4400)`.
