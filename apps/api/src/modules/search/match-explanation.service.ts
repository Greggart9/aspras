import { normalizeConventionalSearchQuery } from "../public/public-staff-search";
import { preprocessInteractiveSearchQuery } from "./hybrid-ranking";

export type StaffMatchEvidenceKind =
  | "EXACT_NAME"
  | "SPECIALIZATION"
  | "QUALIFICATION"
  | "TEACHING"
  | "PROFESSIONAL_EXPERIENCE"
  | "DECLARED_RESEARCH_INTEREST"
  | "VERIFIED_PUBLICATION"
  | "CONFIRMED_RESEARCH_AREA"
  | "ACADEMIC_PROFILE_SEMANTIC_MATCH"
  | "RESEARCH_EXPERTISE_SEMANTIC_MATCH";

export interface StaffMatchEvidenceItem {
  kind: StaffMatchEvidenceKind;
  label: string;
  detail: string;
}

/**
 * Strictly authorized public projection used to construct truthful,
 * privacy-safe match explanations. Private fields (email, office location,
 * staffCode, unverified publications, pending/rejected classification
 * suggestions, admin review notes) are never part of this contract.
 */
export interface PublicStaffEvidenceSource {
  displayName: string;
  departmentName: string;
  facultyName: string;
  specializations: readonly string[];
  teachingInterests: readonly string[];
  qualifications: ReadonlyArray<{
    degree: string;
    fieldOfStudy: string;
    institution: string;
  }>;
  coursesTaught: ReadonlyArray<{
    title: string;
    code: string | null;
  }>;
  experiences: ReadonlyArray<{
    role: string;
    institution: string;
  }>;
  declaredResearchInterests: ReadonlyArray<{
    name: string;
  }>;
  verifiedPublications: ReadonlyArray<{
    title: string;
    keywords: readonly string[];
    confirmedResearchAreas: readonly string[];
    confirmedExtractedKeywords: readonly string[];
  }>;
}

export interface StaffMatchSignals {
  exactNameMatch: boolean;
  conventionalMatched: boolean;
  profileSemanticMatched: boolean;
  researchSemanticMatched: boolean;
}

const QUERY_STOPWORDS = new Set([
  "a",
  "about",
  "academic",
  "all",
  "an",
  "and",
  "any",
  "are",
  "as",
  "at",
  "be",
  "by",
  "can",
  "department",
  "do",
  "does",
  "dr",
  "expert",
  "experts",
  "faculty",
  "find",
  "for",
  "from",
  "has",
  "have",
  "in",
  "into",
  "is",
  "lecturer",
  "looking",
  "member",
  "members",
  "of",
  "on",
  "or",
  "prof",
  "professor",
  "research",
  "researcher",
  "researchers",
  "specialist",
  "specialists",
  "staff",
  "studies",
  "study",
  "teach",
  "teaches",
  "teaching",
  "that",
  "the",
  "their",
  "to",
  "university",
  "who",
  "with",
  "work",
  "working",
  "works"
]);

function extractContentTerms(rawQuery: string): string[] {
  const preprocessed = preprocessInteractiveSearchQuery(rawQuery);
  const normalized = normalizeConventionalSearchQuery(preprocessed);
  const rawParts = preprocessed
    .toLowerCase()
    .split(/[^a-z0-9+.#-]+/)
    .map((part) => part.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ""))
    .filter(Boolean);

  const seen = new Set<string>();
  const terms: string[] = [];

  for (const part of [...rawParts, ...normalized.tokens]) {
    if (part.length < 2) continue;
    if (QUERY_STOPWORDS.has(part)) continue;
    if (seen.has(part)) continue;
    seen.add(part);
    terms.push(part);
    if (terms.length >= 12) break;
  }

  return terms;
}

function matchesAnyTerm(text: string, terms: readonly string[]): boolean {
  if (!text || terms.length === 0) return false;
  const lower = text.toLowerCase();
  return terms.some((term) => {
    if (term.length <= 2) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`\\b${escaped}\\b`, "i").test(lower);
    }
    return lower.includes(term);
  });
}

function truncateText(value: string, maxLen = 78): string {
  const clean = value.trim().replace(/\s+/g, " ");
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).replace(/\s+\S*$/, "").trim()}…`;
}

/**
 * Generates concise, strictly evidence-grounded match explanations from currently
 * authorized public fields and actual retrieval channel signals.
 *
 * Guarantees:
 * - Never fabricates field matches that are absent from the public staff record.
 * - Never exposes raw cosine similarity scores, percentages, or vectors.
 * - Never claims verified publication or research evidence for cold-start staff
 *   who have no verified publications.
 */
export function buildStaffMatchEvidence(params: {
  query: string;
  source: PublicStaffEvidenceSource;
  signals: StaffMatchSignals;
  maxItems?: number;
}): StaffMatchEvidenceItem[] {
  const maxItems = Math.max(1, Math.min(params.maxItems ?? 3, 4));
  const terms = extractContentTerms(params.query);
  const items: StaffMatchEvidenceItem[] = [];
  const usedKinds = new Set<StaffMatchEvidenceKind>();

  const pushItem = (item: StaffMatchEvidenceItem) => {
    if (items.length >= maxItems || usedKinds.has(item.kind)) return;
    usedKinds.add(item.kind);
    items.push(item);
  };

  const { source, signals } = params;

  // 1. Exact full-name match
  if (signals.exactNameMatch) {
    pushItem({
      kind: "EXACT_NAME",
      label: "Exact name match",
      detail: source.displayName
    });
  }

  // 2. Declared areas of specialization
  const matchedSpecializations = source.specializations.filter((sp) => matchesAnyTerm(sp, terms));
  if (matchedSpecializations.length > 0) {
    pushItem({
      kind: "SPECIALIZATION",
      label: "Specialization",
      detail: truncateText(matchedSpecializations.slice(0, 2).join(", "))
    });
  }

  // 3. Qualifications
  const matchedQual = source.qualifications.find((q) =>
    matchesAnyTerm(`${q.degree} ${q.fieldOfStudy} ${q.institution}`, terms)
  );
  if (matchedQual) {
    pushItem({
      kind: "QUALIFICATION",
      label: "Qualification",
      detail: truncateText(`${matchedQual.degree} in ${matchedQual.fieldOfStudy}`)
    });
  }

  // 4. Teaching interests or courses taught
  const matchedCourses = source.coursesTaught
    .filter((c) => matchesAnyTerm(`${c.code ?? ""} ${c.title}`, terms))
    .map((c) => (c.code ? `${c.code} ${c.title}` : c.title));
  const matchedTeachingInterests = source.teachingInterests.filter((t) => matchesAnyTerm(t, terms));
  const teachingMatches = [...matchedCourses, ...matchedTeachingInterests];
  if (teachingMatches.length > 0) {
    pushItem({
      kind: "TEACHING",
      label: "Teaching",
      detail: truncateText(teachingMatches.slice(0, 2).join(", "))
    });
  }

  // 5. Academic and professional experience
  const matchedExp = source.experiences.find((e) =>
    matchesAnyTerm(`${e.role} ${e.institution}`, terms)
  );
  if (matchedExp) {
    pushItem({
      kind: "PROFESSIONAL_EXPERIENCE",
      label: "Experience",
      detail: truncateText(
        matchedExp.institution ? `${matchedExp.role}, ${matchedExp.institution}` : matchedExp.role
      )
    });
  }

  // 6. Declared research interests
  const matchedDeclaredInterests = source.declaredResearchInterests
    .filter((i) => matchesAnyTerm(i.name, terms))
    .map((i) => i.name);
  if (matchedDeclaredInterests.length > 0) {
    pushItem({
      kind: "DECLARED_RESEARCH_INTEREST",
      label: "Research interest",
      detail: truncateText(matchedDeclaredInterests.slice(0, 2).join(", "))
    });
  }

  // 7. Confirmed Phase 14 research areas on verified publications
  const matchedConfirmedAreas: string[] = [];
  const seenConfirmedAreas = new Set<string>();
  for (const pub of source.verifiedPublications) {
    for (const areaName of pub.confirmedResearchAreas) {
      const key = areaName.toLowerCase();
      if (!seenConfirmedAreas.has(key) && matchesAnyTerm(areaName, terms)) {
        seenConfirmedAreas.add(key);
        matchedConfirmedAreas.push(areaName);
      }
    }
  }
  if (matchedConfirmedAreas.length > 0) {
    pushItem({
      kind: "CONFIRMED_RESEARCH_AREA",
      label: "Confirmed research area",
      detail: truncateText(matchedConfirmedAreas.slice(0, 2).join(", "))
    });
  }

  // 8. Verified publications (title, author keywords, or confirmed extracted keywords)
  const matchedPub = source.verifiedPublications.find(
    (pub) =>
      matchesAnyTerm(pub.title, terms) ||
      pub.keywords.some((kw) => matchesAnyTerm(kw, terms)) ||
      pub.confirmedExtractedKeywords.some((kw) => matchesAnyTerm(kw, terms))
  );
  if (matchedPub) {
    pushItem({
      kind: "VERIFIED_PUBLICATION",
      label: "Verified publication",
      detail: truncateText(matchedPub.title)
    });
  }

  // 9. Semantic retrieval signals (truthful, grounded strictly in active channels)
  const hasExplicitProfileFieldEvidence =
    usedKinds.has("SPECIALIZATION") ||
    usedKinds.has("QUALIFICATION") ||
    usedKinds.has("TEACHING") ||
    usedKinds.has("PROFESSIONAL_EXPERIENCE");

  if (signals.profileSemanticMatched && (!hasExplicitProfileFieldEvidence || items.length < 2)) {
    pushItem({
      kind: "ACADEMIC_PROFILE_SEMANTIC_MATCH",
      label: "Academic profile match",
      detail: "Semantically related to public academic profile"
    });
  }

  const hasExplicitResearchEvidence =
    usedKinds.has("DECLARED_RESEARCH_INTEREST") ||
    usedKinds.has("CONFIRMED_RESEARCH_AREA") ||
    usedKinds.has("VERIFIED_PUBLICATION");

  if (signals.researchSemanticMatched && !hasExplicitResearchEvidence) {
    const hasVerifiedPubs = source.verifiedPublications.length > 0;
    const hasDeclaredInterests = source.declaredResearchInterests.length > 0;
    if (hasVerifiedPubs && hasDeclaredInterests) {
      pushItem({
        kind: "RESEARCH_EXPERTISE_SEMANTIC_MATCH",
        label: "Research expertise match",
        detail: "Semantically related to verified publications and declared research interests"
      });
    } else if (hasVerifiedPubs) {
      pushItem({
        kind: "RESEARCH_EXPERTISE_SEMANTIC_MATCH",
        label: "Research expertise match",
        detail: "Semantically related to verified research publications"
      });
    } else if (hasDeclaredInterests) {
      pushItem({
        kind: "RESEARCH_EXPERTISE_SEMANTIC_MATCH",
        label: "Research expertise match",
        detail: "Semantically related to declared research interests"
      });
    }
  }

  return items;
}
