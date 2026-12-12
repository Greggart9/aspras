import { Prisma, PublicationStatus } from "@prisma/client";
import { PUBLIC_CONFIRMED_MANUAL_INTEREST_WHERE } from "./public-eligibility";

/**
 * Reusable conventional text search baseline for public academic staff discovery.
 * Designed to remain cleanly decoupled so Phase 15 can layer semantic search alongside it
 * and Phase 18 can evaluate conventional vs. semantic retrieval on identical datasets.
 *
 * Security & privacy guarantee:
 * - Only queries fields explicitly authorized for public discovery.
 * - NEVER searches User.email, AcademicStaff.officeLocation, AcademicStaff.staffCode,
 *   unverified publications (DRAFT/PENDING/REJECTED), or PublicationReview notes.
 */

export const MAX_CONVENTIONAL_SEARCH_TOKENS = 8;

/**
 * Escapes PostgreSQL LIKE/ILIKE metacharacters so user search tokens match literally.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

const LEADING_ACADEMIC_TITLE_PATTERN =
  /^(?:prof\.?|professor|dr\.?|doctor|mr\.?|mrs\.?|ms\.?|engr\.?|assoc\.?\s+prof\.?)\s+/i;

export interface NormalizedConventionalQuery {
  raw: string;
  normalized: string;
  /** Query with common leading academic title prefix stripped (e.g. "Dr. David Adewale" -> "david adewale"). */
  withoutTitle: string;
  /** Bounded deduplicated lowercase tokens used for AND matching across public fields. */
  tokens: string[];
  /** Tokens derived from `withoutTitle` for strong name matching. */
  nameTokens: string[];
}

export function normalizeConventionalSearchQuery(raw: string): NormalizedConventionalQuery {
  const collapsed = raw.trim().replace(/\s+/g, " ");
  const normalized = collapsed.toLowerCase();
  const withoutTitle = normalized.replace(LEADING_ACADEMIC_TITLE_PATTERN, "").trim();

  const splitUnique = (text: string): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const part of text.split(/\s+/)) {
      const cleaned = part.replace(/^[,;:()[\]]+|[,;:()[\]]+$/g, "");
      if (!cleaned || seen.has(cleaned)) continue;
      seen.add(cleaned);
      out.push(cleaned);
      if (out.length >= MAX_CONVENTIONAL_SEARCH_TOKENS) break;
    }
    return out;
  };

  return {
    raw: collapsed,
    normalized,
    withoutTitle: withoutTitle || normalized,
    tokens: splitUnique(withoutTitle || normalized),
    nameTokens: splitUnique(withoutTitle || normalized)
  };
}

/**
 * Builds a Prisma WHERE clause matching a single token across all authorized public fields
 * of an AcademicStaff record. All tokens combine via AND so multi-word queries like
 * "David Adewale" or "Computing Cybersecurity" match accurately without false positives.
 */
function buildSingleTokenPublicWhere(token: string): Prisma.AcademicStaffWhereInput {
  return {
    OR: [
      { firstName: { contains: token, mode: "insensitive" } },
      { middleName: { contains: token, mode: "insensitive" } },
      { lastName: { contains: token, mode: "insensitive" } },
      { academicTitle: { contains: token, mode: "insensitive" } },
      { academicRank: { contains: token, mode: "insensitive" } },
      { biography: { contains: token, mode: "insensitive" } },
      {
        department: {
          name: { contains: token, mode: "insensitive" }
        }
      },
      {
        department: {
          faculty: {
            name: { contains: token, mode: "insensitive" }
          }
        }
      },
      {
        qualifications: {
          some: {
            OR: [
              { degree: { contains: token, mode: "insensitive" } },
              { fieldOfStudy: { contains: token, mode: "insensitive" } },
              { institution: { contains: token, mode: "insensitive" } }
            ]
          }
        }
      },
      {
        coursesTaught: {
          some: {
            OR: [
              { title: { contains: token, mode: "insensitive" } },
              { code: { contains: token, mode: "insensitive" } }
            ]
          }
        }
      },
      {
        experiences: {
          some: {
            OR: [
              { role: { contains: token, mode: "insensitive" } },
              { institution: { contains: token, mode: "insensitive" } }
            ]
          }
        }
      },
      {
        interests: {
          some: {
            ...PUBLIC_CONFIRMED_MANUAL_INTEREST_WHERE,
            area: {
              isActive: true,
              name: { contains: token, mode: "insensitive" }
            }
          }
        }
      },
      {
        authorships: {
          some: {
            publication: {
              status: PublicationStatus.VERIFIED,
              OR: [
                { title: { contains: token, mode: "insensitive" } },
                // Exact token match on verified publication keywords; substring matching also checked in scorer
                { keywords: { has: token } }
              ]
            }
          }
        }
      }
    ]
  };
}

/**
 * Note: Prisma's `String[]` array filters (`has`) are exact-case only in PostgreSQL,
 * so for `specializations`, `teachingInterests`, and `publication.keywords` case-insensitive
 * substring matching, we complement Prisma relational filters with safe array checks when needed.
 */
export function buildConventionalSearchPrismaWhere(
  query: NormalizedConventionalQuery
): Prisma.AcademicStaffWhereInput {
  if (query.tokens.length === 0) return {};
  return {
    AND: query.tokens.map(buildSingleTokenPublicWhere)
  };
}

export interface SearchablePublicStaffDocument {
  academicTitle: string | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
  academicRank: string;
  biography: string | null;
  specializations: string[];
  teachingInterests: string[];
  departmentName: string;
  facultyName: string;
  qualifications: Array<{ degree: string; fieldOfStudy: string; institution: string }>;
  coursesTaught: Array<{ title: string; code: string | null }>;
  experiences: Array<{ role: string; institution: string }>;
  researchInterestNames: string[];
  verifiedPublications: Array<{ title: string; keywords: string[] }>;
}

/**
 * Deterministic conventional relevance weights (provisional MVP baseline):
 * 1. Exact normalized full-name match (with or without title): 1000
 * 2. Strong first-name + last-name multi-token match: 700
 * 3. Partial name / title+name match: 450
 * 4. Declared specialization match: 300 (exact: +80)
 * 5. Department or faculty match: 220
 * 6. Teaching interest, course, or qualification match: 160
 * 7. Biography or experience match: 110
 * 8. Declared research interest match: 90
 * 9. Verified publication title or keyword match: 60
 *
 * Returns 0 when the staff document does not match ALL normalized query tokens across
 * authorized public fields. Never uses publication volume, rank, or completeness to score.
 */
export function scoreConventionalStaffMatch(
  doc: SearchablePublicStaffDocument,
  query: NormalizedConventionalQuery
): number {
  if (query.tokens.length === 0) return 0;

  const first = doc.firstName.trim().toLowerCase();
  const middle = (doc.middleName ?? "").trim().toLowerCase();
  const last = doc.lastName.trim().toLowerCase();
  const title = (doc.academicTitle ?? "").trim().toLowerCase();
  const fullNameNoMiddle = [first, last].filter(Boolean).join(" ");
  const fullNameWithMiddle = [first, middle, last].filter(Boolean).join(" ");
  const fullDisplayName = [title, first, middle, last].filter(Boolean).join(" ");
  const fullDisplayNoMiddle = [title, first, last].filter(Boolean).join(" ");

  const specializations = doc.specializations.map((s) => s.toLowerCase());
  const teachingInterests = doc.teachingInterests.map((t) => t.toLowerCase());
  const dept = doc.departmentName.toLowerCase();
  const faculty = doc.facultyName.toLowerCase();
  const rank = doc.academicRank.toLowerCase();
  const bio = (doc.biography ?? "").toLowerCase();
  const qualTexts = doc.qualifications.map((q) =>
    `${q.degree} ${q.fieldOfStudy} ${q.institution}`.toLowerCase()
  );
  const courseTexts = doc.coursesTaught.map((c) => `${c.code ?? ""} ${c.title}`.toLowerCase());
  const expTexts = doc.experiences.map((e) => `${e.role} ${e.institution}`.toLowerCase());
  const researchNames = doc.researchInterestNames.map((n) => n.toLowerCase());
  const pubTexts = doc.verifiedPublications.map((p) =>
    `${p.title} ${p.keywords.join(" ")}`.toLowerCase()
  );

  // Every token must match at least one authorized public field (AND semantics)
  for (const token of query.tokens) {
    const matched =
      fullDisplayName.includes(token) ||
      rank.includes(token) ||
      dept.includes(token) ||
      faculty.includes(token) ||
      bio.includes(token) ||
      specializations.some((s) => s.includes(token)) ||
      teachingInterests.some((t) => t.includes(token)) ||
      qualTexts.some((q) => q.includes(token)) ||
      courseTexts.some((c) => c.includes(token)) ||
      expTexts.some((e) => e.includes(token)) ||
      researchNames.some((r) => r.includes(token)) ||
      pubTexts.some((p) => p.includes(token));
    if (!matched) {
      return 0;
    }
  }

  let score = 0;

  // 1. Exact full-name match
  if (
    query.withoutTitle === fullNameNoMiddle ||
    query.withoutTitle === fullNameWithMiddle ||
    query.normalized === fullDisplayName ||
    query.normalized === fullDisplayNoMiddle
  ) {
    score += 1000;
  } else {
    // 2. Strong first + last name match (all name tokens match parts of the person's name)
    const allTokensInName = query.nameTokens.every(
      (token) =>
        first.includes(token) ||
        last.includes(token) ||
        (middle.length > 0 && middle.includes(token))
    );
    const hitsFirst = query.nameTokens.some((token) => first.includes(token));
    const hitsLast = query.nameTokens.some((token) => last.includes(token));

    if (query.nameTokens.length >= 2 && allTokensInName && hitsFirst && hitsLast) {
      score += 700;
    } else if (allTokensInName && (hitsFirst || hitsLast)) {
      // 3. Partial / single-token name match
      const exactFirstOrLast = query.nameTokens.some((t) => t === first || t === last);
      score += exactFirstOrLast ? 520 : 450;
    } else if (hitsFirst || hitsLast) {
      score += 260;
    }
  }

  // 4. Declared specialization match
  if (specializations.some((s) => s === query.normalized)) {
    score += 380;
  } else if (
    specializations.some((s) => s.includes(query.normalized)) ||
    query.tokens.every((t) => specializations.some((s) => s.includes(t)))
  ) {
    score += 300;
  } else if (query.tokens.some((t) => specializations.some((s) => s.includes(t)))) {
    score += 180;
  }

  // 5. Department or faculty match
  if (dept.includes(query.normalized) || faculty.includes(query.normalized)) {
    score += 220;
  } else if (query.tokens.some((t) => dept.includes(t) || faculty.includes(t))) {
    score += 130;
  }

  // 6. Teaching interests, courses, or qualifications match
  const hitsTeachingOrQual =
    query.tokens.some((t) => teachingInterests.some((ti) => ti.includes(t))) ||
    query.tokens.some((t) => courseTexts.some((c) => c.includes(t))) ||
    query.tokens.some((t) => qualTexts.some((q) => q.includes(t)));
  if (hitsTeachingOrQual) {
    score += 160;
  }

  // 7. Biography or experience match
  const hitsBioOrExp =
    query.tokens.some((t) => bio.includes(t)) ||
    query.tokens.some((t) => expTexts.some((e) => e.includes(t)));
  if (hitsBioOrExp) {
    score += 110;
  }

  // 8. Declared research interest match
  if (query.tokens.some((t) => researchNames.some((r) => r.includes(t)))) {
    score += 90;
  }

  // 9. Verified publication title or keyword match (bounded contribution; never scales with volume)
  if (query.tokens.some((t) => pubTexts.some((p) => p.includes(t)))) {
    score += 60;
  }

  // Fallback positive score if matched via academicRank / title alone
  if (score === 0) {
    score = 50;
  }

  return score;
}
