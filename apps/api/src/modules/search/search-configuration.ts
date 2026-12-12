import { env } from "../../config/env";

/**
 * Versioned engineering configuration for Phase 15 hybrid academic staff search.
 *
 * Weights reflect ASPRAS's staff-first hierarchy:
 * - Academic Profile semantic channel (0.50): primary channel covering specialization,
 *   biography, qualifications, teaching interests, courses, experience, achievements,
 *   and declared research interests. Ensures cold-start staff with zero publications
 *   remain strongly discoverable.
 * - Research Expertise semantic channel (0.25): enriching signal from verified
 *   publications and declared research areas.
 * - Conventional text channel (0.25): lexical precision for exact names, course codes,
 *   acronyms, department names, and literal expertise phrases.
 *
 * These are transparent provisional engineering defaults subject to formal evaluation
 * in Phase 18.
 */
export const HYBRID_SEARCH_METHODOLOGY_VERSION = "hybrid-rrf-v1";

export const HYBRID_SEARCH_MAX_QUERY_LENGTH = 300;

export const HYBRID_SEARCH_CHANNEL_WEIGHTS = {
  profileSemantic: 0.5,
  researchSemantic: 0.25,
  conventional: 0.25
} as const;

export interface IntelligentSearchRuntimeConfig {
  methodologyVersion: string;
  timeoutMs: number;
  profileThreshold: number;
  researchThreshold: number;
  rrfK: number;
  candidateLimit: number;
  weights: {
    profileSemantic: number;
    researchSemantic: number;
    conventional: number;
  };
}

export function getIntelligentSearchConfig(
  overrides: Partial<IntelligentSearchRuntimeConfig> = {}
): IntelligentSearchRuntimeConfig {
  return {
    methodologyVersion: overrides.methodologyVersion ?? HYBRID_SEARCH_METHODOLOGY_VERSION,
    timeoutMs: overrides.timeoutMs ?? env.INTELLIGENCE_SEARCH_TIMEOUT_MS,
    profileThreshold: overrides.profileThreshold ?? env.INTELLIGENCE_SEARCH_PROFILE_THRESHOLD,
    researchThreshold: overrides.researchThreshold ?? env.INTELLIGENCE_SEARCH_RESEARCH_THRESHOLD,
    rrfK: overrides.rrfK ?? env.INTELLIGENCE_SEARCH_RRF_K,
    candidateLimit: overrides.candidateLimit ?? env.INTELLIGENCE_SEARCH_CANDIDATE_LIMIT,
    weights: {
      profileSemantic:
        overrides.weights?.profileSemantic ?? HYBRID_SEARCH_CHANNEL_WEIGHTS.profileSemantic,
      researchSemantic:
        overrides.weights?.researchSemantic ?? HYBRID_SEARCH_CHANNEL_WEIGHTS.researchSemantic,
      conventional: overrides.weights?.conventional ?? HYBRID_SEARCH_CHANNEL_WEIGHTS.conventional
    }
  };
}
