export interface JaccardSimilarityResult {
  /**
   * True ONLY when BOTH sets contain at least one valid normalized identifier.
   * Two empty sets are NEVER treated as a match (available: false, score: null).
   */
  available: boolean;
  /** Value in [0, 1] when available is true; null when either set is empty/missing. */
  score: number | null;
  /** Distinct normalized identifiers present in both sets (sorted deterministically). */
  sharedIds: string[];
  intersectionSize: number;
  unionSize: number;
}

export function normalizeIdentifierSet(
  values: readonly string[] | null | undefined,
  options: { caseInsensitive?: boolean } = {}
): Set<string> {
  const out = new Set<string>();
  if (!values) return out;
  for (const raw of values) {
    if (typeof raw !== "string") continue;
    const cleaned = raw.trim().replace(/\s+/g, " ");
    if (!cleaned) continue;
    out.add(options.caseInsensitive ? cleaned.toLowerCase() : cleaned);
  }
  return out;
}

/**
 * Reusable Jaccard set-similarity utility:
 *
 *   J(A, B) = |A ∩ B| / |A ∪ B|
 *
 * Distinguishes:
 * - Available with positive overlap (available = true, score in (0, 1])
 * - Available with zero overlap (both sets non-empty and disjoint -> available = true, score = 0)
 * - Unavailable (at least one set is empty -> available = false, score = null)
 */
export function computeJaccardSimilarity(
  setAValues: readonly string[] | null | undefined,
  setBValues: readonly string[] | null | undefined,
  options: { caseInsensitive?: boolean } = {}
): JaccardSimilarityResult {
  const setA = normalizeIdentifierSet(setAValues, options);
  const setB = normalizeIdentifierSet(setBValues, options);

  if (setA.size === 0 || setB.size === 0) {
    return {
      available: false,
      score: null,
      sharedIds: [],
      intersectionSize: 0,
      unionSize: setA.size + setB.size
    };
  }

  const shared: string[] = [];
  const union = new Set<string>(setA);
  for (const item of setB) {
    union.add(item);
    if (setA.has(item)) {
      shared.push(item);
    }
  }

  shared.sort((a, b) => a.localeCompare(b));
  const intersectionSize = shared.length;
  const unionSize = union.size;
  const score = unionSize > 0 ? intersectionSize / unionSize : 0;

  return {
    available: true,
    score: Math.max(0, Math.min(1, score)),
    sharedIds: shared,
    intersectionSize,
    unionSize
  };
}
