export const DEFAULT_INTELLIGENCE_MODEL_ID = "sentence-transformers/all-MiniLM-L6-v2";
export const INTELLIGENCE_EMBEDDING_DIMENSION = 384;
export const INTELLIGENCE_PREPROCESSING_VERSION = "v1";
export const INTELLIGENCE_REPRESENTATION_VERSION = "v1";

/**
 * Provisional engineering defaults for combining verified publication embeddings
 * and declared research interests when both sources exist for a staff member.
 * These are engineering defaults, not empirically validated scientific constants.
 */
export const STAFF_RESEARCH_EXPERTISE_WEIGHTS = {
  verifiedPublications: 0.7,
  declaredInterests: 0.3
} as const;

export const INTELLIGENCE_LEASE_DURATION_MS = 120_000;
export const INTELLIGENCE_RETRY_BASE_MS = 5_000;
export const INTELLIGENCE_RETRY_MAX_MS = 300_000;
