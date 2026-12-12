import {
  normalizeConventionalSearchQuery,
  type NormalizedConventionalQuery
} from "../public/public-staff-search";
import type { IntelligentSearchRuntimeConfig } from "./search-configuration";

export interface ConventionalCandidateInput {
  staffId: string;
  /** 1-based rank within the conventional retrieval channel */
  rank: number;
  score: number;
  isExactName: boolean;
  firstName?: string;
  lastName?: string;
}

export interface SemanticCandidateInput {
  staffId: string;
  /** 1-based rank within this semantic retrieval channel */
  rank: number;
  similarity: number;
}

export interface FusedStaffCandidate {
  staffId: string;
  /** 0 for exact normalized full-name matches, 1 for ordinary hybrid-fused results */
  priorityTier: 0 | 1;
  rrfScore: number;
  isExactName: boolean;
  conventionalRank: number | null;
  conventionalScore: number | null;
  profileSemanticRank: number | null;
  profileSimilarity: number | null;
  researchSemanticRank: number | null;
  researchSimilarity: number | null;
  bestSemanticSimilarity: number | null;
}

function stripControlChars(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (
      code <= 0x08 ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f) ||
      (code >= 0x7f && code <= 0x9f)
    ) {
      out += " ";
    } else {
      out += input[i]!;
    }
  }
  return out;
}

/**
 * Deterministic query preprocessing aligned with Python `text_preprocessor.py`:
 * NFKC normalization, zero-width/control character removal, and whitespace collapsing.
 * Preserves natural-language phrasing rather than stripping stopwords.
 */
export function preprocessInteractiveSearchQuery(raw: string): string {
  return stripControlChars(raw.normalize("NFKC").replace(/[\u200b-\u200d\ufeff]/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Determines whether a normalized user query is an exact full-name match for a staff member
 * (matching "First Last", "First Middle Last", "Title First Last", or "Title First Middle Last").
 */
export function isExactStaffNameMatch(
  staff: {
    academicTitle?: string | null;
    firstName: string;
    middleName?: string | null;
    lastName: string;
  },
  query: NormalizedConventionalQuery
): boolean {
  if (!query.normalized) return false;
  const first = staff.firstName.trim().toLowerCase();
  const middle = (staff.middleName ?? "").trim().toLowerCase();
  const last = staff.lastName.trim().toLowerCase();
  const title = (staff.academicTitle ?? "").trim().toLowerCase();

  const fullNameNoMiddle = [first, last].filter(Boolean).join(" ");
  const fullNameWithMiddle = [first, middle, last].filter(Boolean).join(" ");
  const fullDisplayName = [title, first, middle, last].filter(Boolean).join(" ");
  const fullDisplayNoMiddle = [title, first, last].filter(Boolean).join(" ");

  return (
    query.withoutTitle === fullNameNoMiddle ||
    query.withoutTitle === fullNameWithMiddle ||
    query.normalized === fullDisplayName ||
    query.normalized === fullDisplayNoMiddle
  );
}

export function normalizeQueryForExactNameCheck(raw: string): NormalizedConventionalQuery {
  return normalizeConventionalSearchQuery(preprocessInteractiveSearchQuery(raw));
}

/**
 * Weighted Reciprocal Rank Fusion (RRF) with exact normalized full-name priority tier:
 *
 *   RRF(d) = sum_{i in activeChannels(d)} (w_i / (k + rank_i(d)))
 *
 * Missing-channel policy (cold-start preservation):
 * - A channel in which candidate `d` does not appear contributes 0 rather than excluding `d`.
 * - Because `profileSemantic` carries the largest weight (0.50 vs 0.25 for `researchSemantic`),
 *   cold-start academic staff with zero verified publications remain strongly rankable via
 *   `ACADEMIC_PROFILE` and conventional matches without being locked out by a missing
 *   `STAFF_RESEARCH_EXPERTISE` vector.
 * - Candidates are strictly deduplicated by `staffId` and deterministically tie-broken.
 */
export function fuseHybridStaffCandidates(params: {
  conventionalHits: readonly ConventionalCandidateInput[];
  profileSemanticHits: readonly SemanticCandidateInput[];
  researchSemanticHits: readonly SemanticCandidateInput[];
  config: Pick<IntelligentSearchRuntimeConfig, "rrfK" | "weights">;
  nameLookup?: ReadonlyMap<string, { firstName: string; lastName: string }>;
}): FusedStaffCandidate[] {
  const { rrfK, weights } = params.config;
  if (!Number.isFinite(rrfK) || rrfK <= 0) {
    throw new Error("RRF constant k must be a positive finite number.");
  }

  const byStaffId = new Map<
    string,
    FusedStaffCandidate & { firstName?: string; lastName?: string }
  >();

  const ensureEntry = (staffId: string) => {
    let entry = byStaffId.get(staffId);
    if (!entry) {
      const lookup = params.nameLookup?.get(staffId);
      entry = {
        staffId,
        priorityTier: 1,
        rrfScore: 0,
        isExactName: false,
        conventionalRank: null,
        conventionalScore: null,
        profileSemanticRank: null,
        profileSimilarity: null,
        researchSemanticRank: null,
        researchSimilarity: null,
        bestSemanticSimilarity: null,
        firstName: lookup?.firstName,
        lastName: lookup?.lastName
      };
      byStaffId.set(staffId, entry);
    }
    return entry;
  };

  for (const hit of params.conventionalHits) {
    if (!Number.isInteger(hit.rank) || hit.rank < 1) continue;
    const entry = ensureEntry(hit.staffId);
    // Keep best rank if a caller ever passes duplicates
    if (entry.conventionalRank === null || hit.rank < entry.conventionalRank) {
      entry.conventionalRank = hit.rank;
      entry.conventionalScore = hit.score;
    }
    if (hit.isExactName) {
      entry.isExactName = true;
      entry.priorityTier = 0;
    }
    if (hit.firstName && !entry.firstName) entry.firstName = hit.firstName;
    if (hit.lastName && !entry.lastName) entry.lastName = hit.lastName;
  }

  for (const hit of params.profileSemanticHits) {
    if (!Number.isInteger(hit.rank) || hit.rank < 1 || !Number.isFinite(hit.similarity)) continue;
    const entry = ensureEntry(hit.staffId);
    if (entry.profileSemanticRank === null || hit.rank < entry.profileSemanticRank) {
      entry.profileSemanticRank = hit.rank;
      entry.profileSimilarity = hit.similarity;
    }
  }

  for (const hit of params.researchSemanticHits) {
    if (!Number.isInteger(hit.rank) || hit.rank < 1 || !Number.isFinite(hit.similarity)) continue;
    const entry = ensureEntry(hit.staffId);
    if (entry.researchSemanticRank === null || hit.rank < entry.researchSemanticRank) {
      entry.researchSemanticRank = hit.rank;
      entry.researchSimilarity = hit.similarity;
    }
  }

  const results: Array<FusedStaffCandidate & { firstName?: string; lastName?: string }> = [];

  for (const entry of byStaffId.values()) {
    let rrfScore = 0;
    if (entry.profileSemanticRank !== null) {
      rrfScore += weights.profileSemantic / (rrfK + entry.profileSemanticRank);
    }
    if (entry.researchSemanticRank !== null) {
      rrfScore += weights.researchSemantic / (rrfK + entry.researchSemanticRank);
    }
    if (entry.conventionalRank !== null) {
      rrfScore += weights.conventional / (rrfK + entry.conventionalRank);
    }

    entry.rrfScore = rrfScore;

    if (entry.profileSimilarity !== null && entry.researchSimilarity !== null) {
      entry.bestSemanticSimilarity = Math.max(entry.profileSimilarity, entry.researchSimilarity);
    } else {
      entry.bestSemanticSimilarity = entry.profileSimilarity ?? entry.researchSimilarity;
    }

    results.push(entry);
  }

  results.sort((a, b) => {
    if (a.priorityTier !== b.priorityTier) {
      return a.priorityTier - b.priorityTier;
    }
    const scoreDiff = b.rrfScore - a.rrfScore;
    if (Math.abs(scoreDiff) > 1e-12) {
      return scoreDiff > 0 ? 1 : -1;
    }
    const simA = a.bestSemanticSimilarity ?? -2;
    const simB = b.bestSemanticSimilarity ?? -2;
    if (Math.abs(simB - simA) > 1e-12) {
      return simB > simA ? 1 : -1;
    }
    const convA = a.conventionalScore ?? -1;
    const convB = b.conventionalScore ?? -1;
    if (convB !== convA) {
      return convB - convA;
    }
    const lastCmp = (a.lastName ?? "").localeCompare(b.lastName ?? "");
    if (lastCmp !== 0) return lastCmp;
    const firstCmp = (a.firstName ?? "").localeCompare(b.firstName ?? "");
    if (firstCmp !== 0) return firstCmp;
    return a.staffId.localeCompare(b.staffId);
  });

  return results.map((entry) => ({
    staffId: entry.staffId,
    priorityTier: entry.priorityTier,
    rrfScore: entry.rrfScore,
    isExactName: entry.isExactName,
    conventionalRank: entry.conventionalRank,
    conventionalScore: entry.conventionalScore,
    profileSemanticRank: entry.profileSemanticRank,
    profileSimilarity: entry.profileSimilarity,
    researchSemanticRank: entry.researchSemanticRank,
    researchSimilarity: entry.researchSimilarity,
    bestSemanticSimilarity: entry.bestSemanticSimilarity
  }));
}
