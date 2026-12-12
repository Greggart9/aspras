import { normalizeDoi } from "../../utils/normalization";
import { escapeLikePattern } from "./public-staff-search";

/**
 * Reusable conventional text search baseline for verified public research publications.
 * Designed to stay cleanly decoupled from future Phase 13–15 semantic retrieval.
 *
 * Security & privacy guarantee:
 * - Strictly applied to status = VERIFIED publications only.
 * - NEVER searches DRAFT/PENDING/REJECTED records, PublicationReview notes/reasons,
 *   User.email, AcademicStaff.biography, officeLocation, or staffCode.
 */

export const MAX_PUBLICATION_SEARCH_TOKENS = 8;

const DOI_PREFIX_DETECT = /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?10\.\d{4,9}\/\S+$/i;

export interface NormalizedPublicationQuery {
  raw: string;
  normalized: string;
  /** Normalized lowercase DOI string when the query looks like a DOI / doi.org URL. */
  doiCandidate: string | null;
  /** Bounded unique lowercase tokens combined with AND semantics across authorized public fields. */
  tokens: string[];
}

export function normalizePublicationSearchQuery(raw: string): NormalizedPublicationQuery {
  const collapsed = raw.trim().replace(/\s+/g, " ");
  const normalized = collapsed.toLowerCase();
  const doiCandidate = DOI_PREFIX_DETECT.test(collapsed) ? normalizeDoi(collapsed) : null;

  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of normalized.split(/\s+/)) {
    const cleaned = part.replace(/^[,;:()[\]]+|[,;:()[\]]+$/g, "");
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    tokens.push(cleaned);
    if (tokens.length >= MAX_PUBLICATION_SEARCH_TOKENS) break;
  }

  return {
    raw: collapsed,
    normalized,
    doiCandidate,
    tokens
  };
}

export interface SearchablePublicPublicationDocument {
  title: string;
  abstract: string | null;
  venue: string | null;
  doi: string | null;
  keywords: string[];
  authorDisplayNames: string[];
  researchAreaNames: string[];
}

/**
 * Deterministic conventional publication relevance scoring:
 * 1. Exact normalized DOI match: 1200
 * 2. Exact normalized title match: 1000
 * 3. Strong all-tokens title match: 700 (partial title match: 420)
 * 4. Author bibliographic name match: 340
 * 5. Author-provided keyword match: 250
 * 6. Publication venue match: 180
 * 7. Confirmed manual research area match: 140
 * 8. Abstract text match: 80
 *
 * Returns 0 when the document does not satisfy the DOI match or all query tokens.
 */
export function scoreConventionalPublicationMatch(
  doc: SearchablePublicPublicationDocument,
  query: NormalizedPublicationQuery
): number {
  const title = doc.title.trim().toLowerCase();
  const abstract = (doc.abstract ?? "").toLowerCase();
  const venue = (doc.venue ?? "").toLowerCase();
  const storedDoi = doc.doi ? normalizeDoi(doc.doi) : null;
  const keywords = doc.keywords.map((k) => k.toLowerCase());
  const authors = doc.authorDisplayNames.map((a) => a.toLowerCase());
  const areas = doc.researchAreaNames.map((r) => r.toLowerCase());

  if (query.doiCandidate && storedDoi) {
    if (storedDoi === query.doiCandidate) {
      return 1200;
    }
    if (storedDoi.includes(query.doiCandidate)) {
      return 950;
    }
  }

  if (query.tokens.length === 0) return 0;

  // Every token must match at least one authorized public publication field (AND semantics)
  for (const token of query.tokens) {
    const matched =
      title.includes(token) ||
      abstract.includes(token) ||
      venue.includes(token) ||
      (storedDoi !== null && storedDoi.includes(token)) ||
      keywords.some((k) => k.includes(token)) ||
      authors.some((a) => a.includes(token)) ||
      areas.some((r) => r.includes(token));
    if (!matched) {
      return 0;
    }
  }

  let score = 0;

  // Exact or strong title match
  if (title === query.normalized) {
    score += 1000;
  } else if (title.includes(query.normalized) || query.tokens.every((t) => title.includes(t))) {
    score += 700;
  } else if (query.tokens.some((t) => title.includes(t))) {
    score += 420;
  }

  // Author bibliographic name match
  if (
    authors.some((a) => a.includes(query.normalized)) ||
    query.tokens.every((t) => authors.some((a) => a.includes(t)))
  ) {
    score += 340;
  } else if (query.tokens.some((t) => authors.some((a) => a.includes(t)))) {
    score += 220;
  }

  // Author-provided keyword match
  if (keywords.some((k) => k === query.normalized || k.includes(query.normalized))) {
    score += 250;
  } else if (query.tokens.some((t) => keywords.some((k) => k.includes(t)))) {
    score += 170;
  }

  // Venue match
  if (venue.includes(query.normalized) || query.tokens.some((t) => venue.includes(t))) {
    score += 180;
  }

  // Research area match
  if (query.tokens.some((t) => areas.some((r) => r.includes(t)))) {
    score += 140;
  }

  // Abstract match
  if (query.tokens.some((t) => abstract.includes(t))) {
    score += 80;
  }

  // DOI substring fallback
  if (score === 0 && storedDoi && query.tokens.every((t) => storedDoi.includes(t))) {
    score = 600;
  }

  return score > 0 ? score : 50;
}

export { escapeLikePattern };
