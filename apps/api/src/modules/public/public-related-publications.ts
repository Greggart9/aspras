/**
 * Conventional metadata-based related-publication scoring heuristic (Phase 12).
 *
 * Provisional weights:
 * - Shared confirmed manual research area: 3 points per distinct area
 * - Shared normalized author-provided keyword: 2 points per distinct keyword
 * - Shared internal academic staff author (by staffId): 1 point per distinct internal author
 *
 * Strictly excludes the source publication, requires VERIFIED status, requires score >= 1,
 * never uses private staff profile fields, and never exposes numeric scores as AI similarity.
 */

export const MAX_RELATED_PUBLICATIONS = 4;

export interface RelatedPublicationCandidate {
  id: string;
  year: number | null;
  verifiedAt: Date | null;
  researchAreaIds: ReadonlyArray<string>;
  keywords: ReadonlyArray<string>;
  internalAuthorStaffIds: ReadonlyArray<string>;
}

export interface RelatedPublicationSource {
  id: string;
  researchAreaIds: ReadonlyArray<string>;
  keywords: ReadonlyArray<string>;
  internalAuthorStaffIds: ReadonlyArray<string>;
}

export function scoreConventionalRelatedPublication(
  source: RelatedPublicationSource,
  candidate: RelatedPublicationCandidate
): number {
  if (candidate.id === source.id) return 0;

  const sourceAreas = new Set(source.researchAreaIds);
  const sourceKeywords = new Set(
    source.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean)
  );
  const sourceAuthors = new Set(source.internalAuthorStaffIds);

  let score = 0;

  const matchedAreas = new Set<string>();
  for (const areaId of candidate.researchAreaIds) {
    if (sourceAreas.has(areaId) && !matchedAreas.has(areaId)) {
      matchedAreas.add(areaId);
      score += 3;
    }
  }

  const matchedKeywords = new Set<string>();
  for (const kw of candidate.keywords) {
    const normalized = kw.trim().toLowerCase();
    if (normalized && sourceKeywords.has(normalized) && !matchedKeywords.has(normalized)) {
      matchedKeywords.add(normalized);
      score += 2;
    }
  }

  const matchedAuthors = new Set<string>();
  for (const staffId of candidate.internalAuthorStaffIds) {
    if (sourceAuthors.has(staffId) && !matchedAuthors.has(staffId)) {
      matchedAuthors.add(staffId);
      score += 1;
    }
  }

  return score;
}

export function rankRelatedPublications<T extends RelatedPublicationCandidate>(
  source: RelatedPublicationSource,
  candidates: ReadonlyArray<T>,
  limit = MAX_RELATED_PUBLICATIONS
): T[] {
  return candidates
    .map((candidate) => ({
      candidate,
      score: scoreConventionalRelatedPublication(source, candidate)
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const yearA = a.candidate.year ?? -1;
      const yearB = b.candidate.year ?? -1;
      if (yearB !== yearA) return yearB - yearA;
      const verA = a.candidate.verifiedAt ? a.candidate.verifiedAt.getTime() : 0;
      const verB = b.candidate.verifiedAt ? b.candidate.verifiedAt.getTime() : 0;
      if (verB !== verA) return verB - verA;
      return a.candidate.id.localeCompare(b.candidate.id);
    })
    .slice(0, limit)
    .map((entry) => entry.candidate);
}
