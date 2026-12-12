import { env } from "../../config/env";

/**
 * Versioned provisional engineering configuration for Phase 16 hybrid
 * content-based academic staff collaborator recommendations.
 *
 * Weights follow the approved Phase 16 initial heuristic:
 * - Research expertise similarity: 0.40
 * - Academic profile similarity:   0.30
 * - Declared research interests:   0.20
 * - Confirmed research areas:      0.10
 *
 * These are transparent provisional engineering defaults, not empirically
 * validated optimal constants. Formal calibration belongs to Phase 18.
 */
export const COLLABORATOR_RECOMMENDATION_METHODOLOGY_VERSION = "hybrid-content-v1";

export const COLLABORATOR_RECOMMENDATION_WEIGHTS = {
  researchExpertise: 0.4,
  academicProfile: 0.3,
  declaredInterests: 0.2,
  confirmedResearchAreas: 0.1
} as const;

export const COLLABORATOR_DEFAULT_LIMIT = 12;
export const COLLABORATOR_MAX_LIMIT = 50;

export interface CollaboratorRecommendationConfig {
  methodologyVersion: string;
  weights: {
    researchExpertise: number;
    academicProfile: number;
    declaredInterests: number;
    confirmedResearchAreas: number;
  };
  profileSimilarityThreshold: number;
  researchSimilarityThreshold: number;
  minCombinedScore: number;
  minConventionalScore: number;
  candidateLimit: number;
}

export function getCollaboratorRecommendationConfig(
  overrides: Partial<CollaboratorRecommendationConfig> = {}
): CollaboratorRecommendationConfig {
  const weights = {
    researchExpertise:
      overrides.weights?.researchExpertise ?? COLLABORATOR_RECOMMENDATION_WEIGHTS.researchExpertise,
    academicProfile:
      overrides.weights?.academicProfile ?? COLLABORATOR_RECOMMENDATION_WEIGHTS.academicProfile,
    declaredInterests:
      overrides.weights?.declaredInterests ?? COLLABORATOR_RECOMMENDATION_WEIGHTS.declaredInterests,
    confirmedResearchAreas:
      overrides.weights?.confirmedResearchAreas ??
      COLLABORATOR_RECOMMENDATION_WEIGHTS.confirmedResearchAreas
  };

  const weightValues = Object.values(weights);
  if (weightValues.some((w) => !Number.isFinite(w) || w < 0)) {
    throw new Error("Recommendation weights must be finite non-negative numbers.");
  }
  const weightSum = weightValues.reduce((sum, w) => sum + w, 0);
  if (!Number.isFinite(weightSum) || weightSum <= 0) {
    throw new Error("Recommendation weights must have a positive sum.");
  }

  return {
    methodologyVersion:
      overrides.methodologyVersion ?? COLLABORATOR_RECOMMENDATION_METHODOLOGY_VERSION,
    weights,
    profileSimilarityThreshold:
      overrides.profileSimilarityThreshold ?? env.INTELLIGENCE_COLLAB_PROFILE_THRESHOLD,
    researchSimilarityThreshold:
      overrides.researchSimilarityThreshold ?? env.INTELLIGENCE_COLLAB_RESEARCH_THRESHOLD,
    minCombinedScore: overrides.minCombinedScore ?? env.INTELLIGENCE_COLLAB_MIN_SCORE,
    minConventionalScore: overrides.minConventionalScore ?? 0.15,
    candidateLimit: overrides.candidateLimit ?? env.INTELLIGENCE_COLLAB_CANDIDATE_LIMIT
  };
}
