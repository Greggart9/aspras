# Experiment A: Intelligent Research Classification Results

Source artifacts:
- `apps/intelligence/evaluation/classification/results/phase18-classification-results.json`
- `apps/intelligence/evaluation/classification/results/phase18-classification-per-category.csv`

## 1. Validation Split Threshold Selection (`n = 4`)

Swept thresholds `[0.25, 0.30, 0.32, 0.35, 0.40, 0.45]` strictly on the 4-document `validation` split:
- `threshold = 0.25`: Micro-P `0.8333`, Micro-R `1.0000`, Micro-F1 `0.9091` (1 false positive in `environmental-science`).
- `threshold = 0.30` (selected, lowest optimal threshold achieving 1.00 Micro-F1 on validation): Micro-P `1.0000`, Micro-R `1.0000`, Micro-F1 `1.0000`, Active-Support Macro-F1 `1.0000` (over `5` validation-present classes; `0.5556` macro across all `9` classes).
- `threshold = 0.45`: Micro-R dropped to `0.4000` (Micro-F1 `0.5714`), confirming `0.45` was overly strict for MiniLM title+abstract similarity.

## 2. Frozen Held-Out Comparison (`n = 8`, `threshold = 0.30`, `maxLabels = 3`)

| Metric | Semantic MiniLM | Lexical Baseline | Delta (Semantic vs Lexical) |
| :--- | :---: | :---: | :---: |
| Micro Precision | **1.0000** | 1.0000 | `0.0000` |
| Micro Recall | **0.7500** | 0.5833 | `+0.1667` |
| Micro F1 | **0.8571** | 0.7368 | **`+0.1203`** |
| Macro F1 (all 9 classes) | **0.7778** | 0.5333 | `+0.2445` |
| Macro F1 (8 active-support classes) | **0.8750** | 0.6000 | **`+0.2750`** |
| Exact Match Ratio | **0.6250** | 0.5000 | `+0.1250` |
| Abstention Rate (0 labels) | **0.0000** | 0.1250 | `-0.1250` |
| Avg Suggested Labels / Doc | `1.12` | `0.88` | `+0.24` |

## 3. Held-Out Per-Category Breakdown

| Taxonomy Category | Support | Semantic (TP / FP / FN) | Semantic F1 | Lexical (TP / FP / FN) | Lexical F1 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `artificial-intelligence` | 3 | 0 / 0 / 3 | `0.0000` | 2 / 0 / 1 | `0.8000` |
| `software-engineering` | 1 | 1 / 0 / 0 | `1.0000` | 1 / 0 / 0 | `1.0000` |
| `cybersecurity` | 2 | 2 / 0 / 0 | `1.0000` | 0 / 0 / 2 | `0.0000` |
| `financial-technology` | 1 | 1 / 0 / 0 | `1.0000` | 0 / 0 / 1 | `0.0000` |
| `public-policy-and-health` | 1 | 1 / 0 / 0 | `1.0000` | 1 / 0 / 0 | `1.0000` |
| `environmental-science` | 2 | 2 / 0 / 0 | `1.0000` | 2 / 0 / 0 | `1.0000` |
| `agricultural-science` | 1 | 1 / 0 / 0 | `1.0000` | 0 / 0 / 1 | `0.0000` |
| `renewable-energy-systems` | 0 | 0 / 0 / 0 | `—` | 0 / 0 / 0 | `—` |
| `education` | 1 | 1 / 0 / 0 | `1.0000` | 1 / 0 / 0 | `1.0000` |

## 4. Failure Analysis & Architectural Justification

- **Lexical Failure Mode**: Missed `cybersecurity` (`2/2`), `financial-technology` (`1/1`), and `agricultural-science` (`1/1`) whenever abstracts described domain concepts without reproducing exact taxonomy strings (e.g., *ransomware*, *mobile banking*, *crop yield*).
- **Semantic Failure Mode**: Missed `artificial-intelligence` (`3/3` FN) on multi-label interdisciplinary papers (`test-01`, `test-05`, `test-06`) because domain application terms dominated the cosine similarity score while generic AI methodology fell slightly below `0.30`. This empirically validates ASPRAS's human-in-the-loop architecture (`AWAITING_REVIEW` -> admin confirmation/manual area addition).
