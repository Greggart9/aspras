# Experiment B: Automated Keyword Extraction Results

Source artifacts:
- `apps/intelligence/evaluation/keywords/results/phase18-keywords-results.json`
- `apps/intelligence/evaluation/keywords/results/phase18-keywords-summary.csv`

## 1. Configuration and Methodology

Evaluated top `k = 6` candidate phrases (`maxCandidates = 48`) across `n = 4` fictional academic abstracts comparing:
1. `tfidf`: Corpus TF-IDF 1–3-grams constrained to normalized noun/phrase candidates.
2. `embeddingOnly`: Cosine similarity between candidate phrase embeddings and document representation.
3. `embeddingMmr`: Same dense relevance combined with Maximal Marginal Relevance (`mmrLambda = 0.7`) to penalize redundant n-gram overlap.

## 2. Quantitative Summary (`k = 6`)

| Method | Exact Prec | Exact Rec | Exact F1 | Token Soft Prec | Token Soft Rec | Token Soft F1 | Lexical Redundancy (↓) | Lexical Diversity (↑) | Source Grounded |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `tfidf` | `0.1250` | `0.1500` | `0.1363` | **0.7667** | `0.3000` | `0.4277` | `0.1528` | `0.8472` | `1.0000` |
| `embeddingOnly` | **0.2083** | **0.2500** | **0.2272** | `0.6341` | `0.4454` | `0.5155` | `0.2881` | `0.7119` | `1.0000` |
| `embeddingMmr` (`λ=0.7`) | `0.1667` | `0.2000` | `0.1818` | `0.6024` | **0.7909** | **0.6808** | **0.0611** | **0.9389** | `1.0000` |

*Exact duplicate normalized strings across all methods: `0.0000`; average extraction time on MiniLM CPU: `46.6–48.0ms` (standalone eval vs benchmark HTTP).*

## 3. Interpretation & Observed Failure Modes

- **Why MMR Appears Lower on Strict Exact-Match F1 Yet Higher on Coverage/Diversity**:
  - `embeddingOnly` selected overlapping surface variations (`"Mobile Banking Applications"`, `"Mobile Banking"`, `"Banking Applications"`, `"Static Vulnerability Detection"`, `"Vulnerability Detection"`), causing high **lexical redundancy (`0.2881`)**.
  - `embeddingMmr` slashed pairwise lexical redundancy by **78.8%** (`0.2881` -> `0.0611`), boosting lexical diversity to **`0.9389`** and **token-level soft F1 to `0.6808`** (`+0.1653` over `embeddingOnly`, `+0.2531` over `tfidf`), retrieving key concepts (`"cryptographic transport controls"`) missed by un-diversified ranking.
- **Observed N-Gram Candidate Boundary Defect**: Because candidate generation extracts raw sliding windows, MMR occasionally promoted grammatical fragments spanning prepositions (e.g., `"applications against credential"` in `kw-01`). In ASPRAS, keyword suggestions undergo administrator/staff review before final publication confirmation, preventing noisy fragments from becoming authoritative labels.
- **Sample Limitation**: `n = 4` fictional abstracts is small; findings demonstrate mechanism mechanics rather than population-wide statistical generalization.
