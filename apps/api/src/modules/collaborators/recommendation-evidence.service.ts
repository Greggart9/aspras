import type { CollaboratorRecommendationConfig } from "./recommendation-configuration";
import type { ScoredCollaboratorCandidate } from "./recommendation-ranking";

export type CollaboratorMatchEvidenceType =
  | "SHARED_DECLARED_INTEREST"
  | "SHARED_CONFIRMED_RESEARCH_AREA"
  | "RELATED_SPECIALIZATION"
  | "RELATED_TEACHING"
  | "RELATED_ACADEMIC_PROFILE"
  | "RELATED_RESEARCH_EXPERTISE"
  | "PREVIOUS_COAUTHORSHIP";

export interface CollaboratorMatchEvidenceItem {
  type: CollaboratorMatchEvidenceType;
  label: string;
  detail: string;
  values?: string[];
}

export interface CollaboratorRelationshipContext {
  sameDepartment: boolean;
  sameFaculty: boolean;
  sharedVerifiedPublicationCount: number;
}

export interface CollaboratorEvidenceCandidateSource {
  specializations: readonly string[];
  teachingInterests: readonly string[];
  declaredInterestNamesById: ReadonlyMap<string, string>;
  confirmedAreaNamesById: ReadonlyMap<string, string>;
  verifiedPublicationCount: number;
  hasDeclaredResearchInterests: boolean;
}

export interface CollaboratorEvidenceSubjectSource {
  specializations: readonly string[];
  teachingInterests: readonly string[];
}

function findSharedNormalizedLabels(
  subjectValues: readonly string[],
  candidateValues: readonly string[]
): string[] {
  const subjectSet = new Set(
    subjectValues.map((v) => v.trim().replace(/\s+/g, " ").toLowerCase()).filter(Boolean)
  );
  const seen = new Set<string>();
  const matched: string[] = [];
  for (const raw of candidateValues) {
    const clean = raw.trim().replace(/\s+/g, " ");
    const key = clean.toLowerCase();
    if (!clean || !subjectSet.has(key) || seen.has(key)) continue;
    seen.add(key);
    matched.push(clean);
  }
  return matched.sort((a, b) => a.localeCompare(b));
}

function formatListForProse(items: readonly string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0]!;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

/**
 * Constructs strictly evidence-grounded, privacy-safe match explanations for
 * a recommended collaborator.
 *
 * Guarantees:
 * - Only uses actual authorized public candidate data and observed scoring signals.
 * - Never exposes raw cosine similarity scores, percentages, or vectors.
 * - Never claims verified publication evidence when the candidate has 0 verified publications.
 * - Clearly separates declared research interests (self-reported) from confirmed
 *   publication-derived research areas (verified scholarly contributions).
 * - Never fabricates availability, personality, or collaboration success predictions.
 */
export function buildCollaboratorMatchEvidence(params: {
  scored: ScoredCollaboratorCandidate;
  subject: CollaboratorEvidenceSubjectSource;
  candidate: CollaboratorEvidenceCandidateSource;
  relationship: CollaboratorRelationshipContext;
  config: CollaboratorRecommendationConfig;
  maxItems?: number;
}): CollaboratorMatchEvidenceItem[] {
  const maxItems = Math.max(1, Math.min(params.maxItems ?? 4, 5));
  const items: CollaboratorMatchEvidenceItem[] = [];
  const used = new Set<CollaboratorMatchEvidenceType>();

  const push = (item: CollaboratorMatchEvidenceItem) => {
    if (items.length >= maxItems || used.has(item.type)) return;
    used.add(item.type);
    items.push(item);
  };

  const { scored, subject, candidate, relationship, config } = params;

  // 1. Shared declared research interests (actual StaffResearchInterest ID intersection)
  if (scored.sharedDeclaredInterestIds.length > 0) {
    const names = scored.sharedDeclaredInterestIds
      .map((id) => candidate.declaredInterestNamesById.get(id))
      .filter((n): n is string => Boolean(n))
      .sort((a, b) => a.localeCompare(b));
    if (names.length > 0) {
      const shown = names.slice(0, 3);
      push({
        type: "SHARED_DECLARED_INTEREST",
        label: "Shared research interests",
        detail: `You both declare research interests in ${formatListForProse(shown)}.`,
        values: shown
      });
    }
  }

  // 2. Shared confirmed publication-derived research areas (VERIFIED publications only)
  if (scored.sharedConfirmedAreaIds.length > 0 && candidate.verifiedPublicationCount > 0) {
    const names = scored.sharedConfirmedAreaIds
      .map((id) => candidate.confirmedAreaNamesById.get(id))
      .filter((n): n is string => Boolean(n))
      .sort((a, b) => a.localeCompare(b));
    if (names.length > 0) {
      const shown = names.slice(0, 3);
      push({
        type: "SHARED_CONFIRMED_RESEARCH_AREA",
        label: "Confirmed research areas",
        detail: `You both have verified research contributions classified under ${formatListForProse(shown)}.`,
        values: shown
      });
    }
  }

  // 3. Exact shared declared specializations
  const sharedSpecs = findSharedNormalizedLabels(subject.specializations, candidate.specializations);
  if (sharedSpecs.length > 0) {
    const shown = sharedSpecs.slice(0, 3);
    push({
      type: "RELATED_SPECIALIZATION",
      label: "Shared specializations",
      detail: `Shared declared specialization in ${formatListForProse(shown)}.`,
      values: shown
    });
  }

  // 4. Exact shared teaching interests
  const sharedTeaching = findSharedNormalizedLabels(
    subject.teachingInterests,
    candidate.teachingInterests
  );
  if (sharedTeaching.length > 0) {
    const shown = sharedTeaching.slice(0, 2);
    push({
      type: "RELATED_TEACHING",
      label: "Shared teaching interests",
      detail: `Shared teaching interest in ${formatListForProse(shown)}.`,
      values: shown
    });
  }

  // 5. Previous verified co-authorship (strictly from distinct VERIFIED publications)
  if (relationship.sharedVerifiedPublicationCount > 0) {
    const count = relationship.sharedVerifiedPublicationCount;
    push({
      type: "PREVIOUS_COAUTHORSHIP",
      label: "Previous co-author",
      detail: `You have ${count} shared verified ${count === 1 ? "publication" : "publications"}.`
    });
  }

  // 6. Aggregate semantic ACADEMIC_PROFILE representation match (truthful, no invented field claims)
  if (
    scored.rawProfileSimilarity !== null &&
    scored.rawProfileSimilarity >= config.profileSimilarityThreshold
  ) {
    push({
      type: "RELATED_ACADEMIC_PROFILE",
      label: "Related academic profile",
      detail: "Your public academic profile representations contain related academic expertise."
    });
  }

  // 7. Aggregate semantic STAFF_RESEARCH_EXPERTISE match (truthful about publication vs declared basis)
  if (
    scored.rawResearchSimilarity !== null &&
    scored.rawResearchSimilarity >= config.researchSimilarityThreshold
  ) {
    const detail =
      candidate.verifiedPublicationCount > 0
        ? "Your research expertise representations show related verified research and declared interests."
        : "Your research expertise representations show related declared research interests.";
    push({
      type: "RELATED_RESEARCH_EXPERTISE",
      label: "Related research expertise",
      detail
    });
  }

  return items;
}
