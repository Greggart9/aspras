import { computeJaccardSimilarity } from "./jaccard";
import type { CollaboratorRecommendationConfig } from "./recommendation-configuration";

export interface CollaboratorSignalCoverage {
  researchExpertiseAvailable: boolean;
  academicProfileAvailable: boolean;
  declaredInterestsAvailable: boolean;
  confirmedResearchAreasAvailable: boolean;
  specializationsAvailable: boolean;
  availableWeight: number;
  positiveSignalCount: number;
  hasSemanticSignal: boolean;
  hasVerifiedPublicationEvidence: boolean;
}

export interface CollaboratorCandidateSignalsInput {
  staffId: string;
  firstName?: string;
  lastName?: string;
  /** Raw cosine similarity in [-1, 1] for STAFF_RESEARCH_EXPERTISE, or null if unavailable. */
  researchSimilarity: number | null;
  /** Raw cosine similarity in [-1, 1] for ACADEMIC_PROFILE, or null if unavailable. */
  profileSimilarity: number | null;
  subjectDeclaredInterestIds: readonly string[];
  candidateDeclaredInterestIds: readonly string[];
  subjectConfirmedAreaIds: readonly string[];
  candidateConfirmedAreaIds: readonly string[];
  subjectSpecializations?: readonly string[];
  candidateSpecializations?: readonly string[];
}

export interface ScoredCollaboratorCandidate {
  staffId: string;
  eligible: boolean;
  mode: "hybrid" | "conventional_fallback";
  combinedScore: number;
  researchScore: number | null;
  profileScore: number | null;
  declaredInterestScore: number | null;
  confirmedAreaScore: number | null;
  specializationScore: number | null;
  rawResearchSimilarity: number | null;
  rawProfileSimilarity: number | null;
  sharedDeclaredInterestIds: string[];
  sharedConfirmedAreaIds: string[];
  sharedSpecializations: string[];
  bestSemanticSimilarity: number | null;
  coverage: CollaboratorSignalCoverage;
  firstName?: string;
  lastName?: string;
}

/**
 * Bounded conversion from cosine similarity [-1, 1] to non-negative ranking signal [0, 1]:
 *   S = max(0, cosine_similarity)
 *
 * Rejects NaN, Infinity, or out-of-range values rather than silently accepting invalid vectors.
 */
export function transformCosineSimilarity(raw: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    throw new Error("Cosine similarity must be a finite number.");
  }
  if (raw < -1.0001 || raw > 1.0001) {
    throw new Error(`Cosine similarity out of valid range [-1, 1]: ${raw}`);
  }
  const clamped = Math.max(-1, Math.min(1, raw));
  return Math.max(0, clamped);
}

/**
 * Deterministic hybrid content-based recommendation scoring:
 *
 *   R = sum(w_i * s_i for available signals) / sum(w_i for available signals)
 *
 * Critical guarantees:
 * - Available zero-valued signals remain in the denominator (NEVER dropped to inflate R).
 * - Only genuinely unavailable signals (e.g. missing compatible embedding or empty set)
 *   are omitted from the denominator.
 * - Minimum relevance policy requires at least one meaningful positive signal AND
 *   combinedScore >= minCombinedScore.
 */
export function scoreHybridCollaboratorCandidate(
  input: CollaboratorCandidateSignalsInput,
  config: CollaboratorRecommendationConfig
): ScoredCollaboratorCandidate {
  const weights = config.weights;

  const researchAvailable = input.researchSimilarity !== null;
  const profileAvailable = input.profileSimilarity !== null;

  const researchScore = researchAvailable
    ? transformCosineSimilarity(input.researchSimilarity!)
    : null;
  const profileScore = profileAvailable
    ? transformCosineSimilarity(input.profileSimilarity!)
    : null;

  const declaredJaccard = computeJaccardSimilarity(
    input.subjectDeclaredInterestIds,
    input.candidateDeclaredInterestIds
  );
  const confirmedJaccard = computeJaccardSimilarity(
    input.subjectConfirmedAreaIds,
    input.candidateConfirmedAreaIds
  );
  const specJaccard = computeJaccardSimilarity(
    input.subjectSpecializations,
    input.candidateSpecializations,
    { caseInsensitive: true }
  );

  let semanticWeightedSum = 0;
  let semanticAvailableWeight = 0;
  let availableWeight = 0;
  let positiveSignalCount = 0;

  if (researchAvailable && researchScore !== null) {
    semanticWeightedSum += weights.researchExpertise * researchScore;
    semanticAvailableWeight += weights.researchExpertise;
    availableWeight += weights.researchExpertise;
    if (input.researchSimilarity! >= config.researchSimilarityThreshold) {
      positiveSignalCount += 1;
    }
  }

  if (profileAvailable && profileScore !== null) {
    semanticWeightedSum += weights.academicProfile * profileScore;
    semanticAvailableWeight += weights.academicProfile;
    availableWeight += weights.academicProfile;
    if (input.profileSimilarity! >= config.profileSimilarityThreshold) {
      positiveSignalCount += 1;
    }
  }

  // Normalize missing signals strictly within the continuous semantic block (0.70 budget),
  // preserving known zero/low semantic signals. Sparse taxonomy overlap signals (0.20 + 0.10)
  // add directly without shrinking the denominator when empty, preventing single-channel
  // cold-start candidates from inflating above multi-signal interdisciplinary matches.
  const semanticWeightBudget = weights.researchExpertise + weights.academicProfile;
  const semanticComponent =
    semanticAvailableWeight > 0
      ? (semanticWeightedSum / semanticAvailableWeight) * semanticWeightBudget
      : 0;

  let structuredComponent = 0;

  if (declaredJaccard.available && declaredJaccard.score !== null) {
    structuredComponent += weights.declaredInterests * declaredJaccard.score;
    availableWeight += weights.declaredInterests;
    if (declaredJaccard.intersectionSize > 0) {
      positiveSignalCount += 1;
    }
  }

  if (confirmedJaccard.available && confirmedJaccard.score !== null) {
    structuredComponent += weights.confirmedResearchAreas * confirmedJaccard.score;
    availableWeight += weights.confirmedResearchAreas;
    if (confirmedJaccard.intersectionSize > 0) {
      positiveSignalCount += 1;
    }
  }

  // If neither semantic channel is available, fall back to available-weight normalization on structured signals
  const structuredWeightBudget = weights.declaredInterests + weights.confirmedResearchAreas;
  const combinedScore =
    semanticAvailableWeight > 0
      ? semanticComponent + structuredComponent
      : availableWeight > 0 && structuredWeightBudget > 0
        ? structuredComponent / availableWeight
        : 0;
  const bestSemanticSimilarity =
    input.researchSimilarity !== null && input.profileSimilarity !== null
      ? Math.max(input.researchSimilarity, input.profileSimilarity)
      : (input.researchSimilarity ?? input.profileSimilarity);

  const hasSemanticSignal =
    (researchAvailable && input.researchSimilarity! >= config.researchSimilarityThreshold) ||
    (profileAvailable && input.profileSimilarity! >= config.profileSimilarityThreshold);

  const meetsMinimumRelevance =
    availableWeight > 0 &&
    positiveSignalCount >= 1 &&
    combinedScore >= config.minCombinedScore;

  return {
    staffId: input.staffId,
    eligible: meetsMinimumRelevance,
    mode: "hybrid",
    combinedScore,
    researchScore,
    profileScore,
    declaredInterestScore: declaredJaccard.score,
    confirmedAreaScore: confirmedJaccard.score,
    specializationScore: specJaccard.score,
    rawResearchSimilarity: input.researchSimilarity,
    rawProfileSimilarity: input.profileSimilarity,
    sharedDeclaredInterestIds: declaredJaccard.sharedIds,
    sharedConfirmedAreaIds: confirmedJaccard.sharedIds,
    sharedSpecializations: specJaccard.sharedIds,
    bestSemanticSimilarity,
    coverage: {
      researchExpertiseAvailable: researchAvailable,
      academicProfileAvailable: profileAvailable,
      declaredInterestsAvailable: declaredJaccard.available,
      confirmedResearchAreasAvailable: confirmedJaccard.available,
      specializationsAvailable: specJaccard.available,
      availableWeight,
      positiveSignalCount,
      hasSemanticSignal,
      hasVerifiedPublicationEvidence:
        confirmedJaccard.intersectionSize > 0 ||
        (researchAvailable && input.researchSimilarity! >= config.researchSimilarityThreshold)
    },
    firstName: input.firstName,
    lastName: input.lastName
  };
}

const CONVENTIONAL_WEIGHTS = {
  declaredInterests: 0.45,
  specializations: 0.35,
  confirmedResearchAreas: 0.2
} as const;

/**
 * Fair non-semantic conventional metadata-overlap recommender used both as:
 * 1. The evaluation baseline (comparing metadata overlap vs. semantic & hybrid).
 * 2. The conservative fallback for private subjects or when semantic embeddings are unavailable.
 *
 * Uses declared research interests, declared specializations, and confirmed publication
 * research areas — NEVER recommending staff solely for sharing a department or faculty.
 */
export function scoreConventionalCollaboratorCandidate(
  input: CollaboratorCandidateSignalsInput,
  config: CollaboratorRecommendationConfig
): ScoredCollaboratorCandidate {
  const declaredJaccard = computeJaccardSimilarity(
    input.subjectDeclaredInterestIds,
    input.candidateDeclaredInterestIds
  );
  const specJaccard = computeJaccardSimilarity(
    input.subjectSpecializations,
    input.candidateSpecializations,
    { caseInsensitive: true }
  );
  const confirmedJaccard = computeJaccardSimilarity(
    input.subjectConfirmedAreaIds,
    input.candidateConfirmedAreaIds
  );

  let weightedSum = 0;
  let availableWeight = 0;
  let positiveSignalCount = 0;

  if (declaredJaccard.available && declaredJaccard.score !== null) {
    weightedSum += CONVENTIONAL_WEIGHTS.declaredInterests * declaredJaccard.score;
    availableWeight += CONVENTIONAL_WEIGHTS.declaredInterests;
    if (declaredJaccard.intersectionSize > 0) positiveSignalCount += 1;
  }
  if (specJaccard.available && specJaccard.score !== null) {
    weightedSum += CONVENTIONAL_WEIGHTS.specializations * specJaccard.score;
    availableWeight += CONVENTIONAL_WEIGHTS.specializations;
    if (specJaccard.intersectionSize > 0) positiveSignalCount += 1;
  }
  if (confirmedJaccard.available && confirmedJaccard.score !== null) {
    weightedSum += CONVENTIONAL_WEIGHTS.confirmedResearchAreas * confirmedJaccard.score;
    availableWeight += CONVENTIONAL_WEIGHTS.confirmedResearchAreas;
    if (confirmedJaccard.intersectionSize > 0) positiveSignalCount += 1;
  }

  const combinedScore = availableWeight > 0 ? weightedSum / availableWeight : 0;
  const eligible =
    availableWeight > 0 &&
    positiveSignalCount >= 1 &&
    combinedScore >= config.minConventionalScore;

  return {
    staffId: input.staffId,
    eligible,
    mode: "conventional_fallback",
    combinedScore,
    researchScore: null,
    profileScore: null,
    declaredInterestScore: declaredJaccard.score,
    confirmedAreaScore: confirmedJaccard.score,
    specializationScore: specJaccard.score,
    rawResearchSimilarity: null,
    rawProfileSimilarity: null,
    sharedDeclaredInterestIds: declaredJaccard.sharedIds,
    sharedConfirmedAreaIds: confirmedJaccard.sharedIds,
    sharedSpecializations: specJaccard.sharedIds,
    bestSemanticSimilarity: null,
    coverage: {
      researchExpertiseAvailable: false,
      academicProfileAvailable: false,
      declaredInterestsAvailable: declaredJaccard.available,
      confirmedResearchAreasAvailable: confirmedJaccard.available,
      specializationsAvailable: specJaccard.available,
      availableWeight,
      positiveSignalCount,
      hasSemanticSignal: false,
      hasVerifiedPublicationEvidence: confirmedJaccard.intersectionSize > 0
    },
    firstName: input.firstName,
    lastName: input.lastName
  };
}

/**
 * Deduplicates by staffId, enforces strict subject self-exclusion, removes
 * below-threshold candidates, and applies deterministic relevance ordering.
 * Never ranks by publication volume, academic rank, or profile completeness.
 */
export function rankCollaboratorCandidates(
  subjectStaffId: string,
  candidates: readonly ScoredCollaboratorCandidate[]
): ScoredCollaboratorCandidate[] {
  const byId = new Map<string, ScoredCollaboratorCandidate>();
  for (const candidate of candidates) {
    if (!candidate.eligible) continue;
    if (candidate.staffId === subjectStaffId) continue;
    const existing = byId.get(candidate.staffId);
    if (!existing || candidate.combinedScore > existing.combinedScore) {
      byId.set(candidate.staffId, candidate);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const scoreDiff = b.combinedScore - a.combinedScore;
    if (Math.abs(scoreDiff) > 1e-12) return scoreDiff > 0 ? 1 : -1;
    if (b.coverage.positiveSignalCount !== a.coverage.positiveSignalCount) {
      return b.coverage.positiveSignalCount - a.coverage.positiveSignalCount;
    }
    const weightDiff = b.coverage.availableWeight - a.coverage.availableWeight;
    if (Math.abs(weightDiff) > 1e-12) return weightDiff > 0 ? 1 : -1;
    const simA = a.bestSemanticSimilarity ?? -2;
    const simB = b.bestSemanticSimilarity ?? -2;
    if (Math.abs(simB - simA) > 1e-12) return simB > simA ? 1 : -1;
    const lastCmp = (a.lastName ?? "").localeCompare(b.lastName ?? "");
    if (lastCmp !== 0) return lastCmp;
    const firstCmp = (a.firstName ?? "").localeCompare(b.firstName ?? "");
    if (firstCmp !== 0) return firstCmp;
    return a.staffId.localeCompare(b.staffId);
  });
}
