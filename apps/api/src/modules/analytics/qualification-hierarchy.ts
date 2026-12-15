export type HighestQualificationCategory =
  | "DOCTORATE"
  | "MASTERS"
  | "POSTGRADUATE_DIPLOMA_OR_FELLOWSHIP"
  | "BACHELORS"
  | "OTHER_OR_UNCLASSIFIED"
  | "NONE_RECORDED";

export interface QualificationCategoryDefinition {
  category: HighestQualificationCategory;
  label: string;
  rank: number;
}

export const QUALIFICATION_CATEGORIES: readonly QualificationCategoryDefinition[] = [
  { category: "DOCTORATE", label: "Doctorate", rank: 1 },
  { category: "MASTERS", label: "Master's", rank: 2 },
  {
    category: "POSTGRADUATE_DIPLOMA_OR_FELLOWSHIP",
    label: "Postgraduate Diploma / Fellowship",
    rank: 3
  },
  { category: "BACHELORS", label: "Bachelor's", rank: 4 },
  { category: "OTHER_OR_UNCLASSIFIED", label: "Other / Unclassified", rank: 5 },
  { category: "NONE_RECORDED", label: "No qualification recorded", rank: 6 }
] as const;

const CATEGORY_RANK_MAP = new Map<HighestQualificationCategory, number>(
  QUALIFICATION_CATEGORIES.map((d) => [d.category, d.rank])
);

const CATEGORY_LABEL_MAP = new Map<HighestQualificationCategory, string>(
  QUALIFICATION_CATEGORIES.map((d) => [d.category, d.label])
);

export function getQualificationCategoryLabel(category: HighestQualificationCategory): string {
  return CATEGORY_LABEL_MAP.get(category) ?? category;
}

const DOCTORATE_PATTERN =
  /\b(ph\.?\s*d\.?|d\.?\s*phil\.?|doctorate|doctor\s+of\b|ed\.?\s*d\.?|d\.?\s*sc\.?|sc\.?\s*d\.?|m\.?\s*d\.?|d\.?\s*litt\.?|j\.?\s*d\.?)\b/i;

const MASTERS_PATTERN =
  /\b(m\.?\s*sc\.?|m\.?\s*phil\.?|m\.?\s*a\.?|m\.?\s*b\.?\s*a\.?|m\.?\s*eng\.?|m\.?\s*f\.?\s*a\.?|m\.?\s*res\.?|m\.?\s*p\.?\s*h\.?|m\.?\s*ed\.?|l\.?\s*l\.?\s*m\.?|m\.?\s*tech\.?|m\.?\s*s\.?|master'?s?|master\s+of\b)\b/i;

const PGD_FELLOWSHIP_PATTERN =
  /\b(p\.?\s*g\.?\s*d\.?\s*e?\.?|pgdip|postgraduate\s+diploma|fellowship|fellow\s+of\b)\b/i;

const BACHELORS_PATTERN =
  /\b(b\.?\s*sc\.?|b\.?\s*a\.?|b\.?\s*eng\.?|b\.?\s*tech\.?|b\.?\s*ed\.?|l\.?\s*l\.?\s*b\.?|b\.?\s*s\.?|bachelor'?s?|bachelor\s+of\b)\b/i;

/**
 * Classifies an arbitrary free-text degree string into a conservative qualification tier
 * while preserving the raw recorded value untouched in the database.
 */
export function classifyQualificationDegree(rawDegree: string): HighestQualificationCategory {
  const normalized = rawDegree.trim().replace(/\s+/g, " ");
  if (!normalized) return "OTHER_OR_UNCLASSIFIED";

  // Ignore "postdoctoral" if mistaken for a doctorate degree string
  const withoutPostdoc = normalized.replace(/\bpost[\s-]?doctoral\b/gi, "");

  if (DOCTORATE_PATTERN.test(withoutPostdoc)) return "DOCTORATE";
  if (MASTERS_PATTERN.test(normalized)) return "MASTERS";
  if (PGD_FELLOWSHIP_PATTERN.test(normalized)) return "POSTGRADUATE_DIPLOMA_OR_FELLOWSHIP";
  if (BACHELORS_PATTERN.test(normalized)) return "BACHELORS";
  return "OTHER_OR_UNCLASSIFIED";
}

export interface HighestQualificationStaffInput {
  staffId: string;
  degrees: readonly string[];
}

export interface HighestQualificationDistributionItem {
  category: HighestQualificationCategory;
  label: string;
  staffCount: number;
}

export interface QualificationAnalyticsSummary {
  totalQualificationRecords: number;
  staffWithQualificationCount: number;
  staffWithoutQualificationCount: number;
  distribution: HighestQualificationDistributionItem[];
}

/**
 * Deduplicates qualification records per academic staff member so each staff member
 * is counted at most once under their highest recorded qualification tier.
 */
export function computeHighestQualificationSummary(
  staffInputs: readonly HighestQualificationStaffInput[]
): QualificationAnalyticsSummary {
  let totalQualificationRecords = 0;
  let staffWithQualificationCount = 0;
  let staffWithoutQualificationCount = 0;

  const counts = new Map<HighestQualificationCategory, number>();
  for (const def of QUALIFICATION_CATEGORIES) {
    counts.set(def.category, 0);
  }

  for (const staff of staffInputs) {
    if (staff.degrees.length === 0) {
      staffWithoutQualificationCount += 1;
      counts.set("NONE_RECORDED", (counts.get("NONE_RECORDED") ?? 0) + 1);
      continue;
    }

    staffWithQualificationCount += 1;
    totalQualificationRecords += staff.degrees.length;

    let highestCategory: HighestQualificationCategory = "OTHER_OR_UNCLASSIFIED";
    let highestRank = CATEGORY_RANK_MAP.get(highestCategory) ?? 5;

    for (const degree of staff.degrees) {
      const cat = classifyQualificationDegree(degree);
      const rank = CATEGORY_RANK_MAP.get(cat) ?? 5;
      if (rank < highestRank) {
        highestCategory = cat;
        highestRank = rank;
      }
    }

    counts.set(highestCategory, (counts.get(highestCategory) ?? 0) + 1);
  }

  const distribution: HighestQualificationDistributionItem[] = QUALIFICATION_CATEGORIES.map((def) => ({
    category: def.category,
    label: def.label,
    staffCount: counts.get(def.category) ?? 0
  }));

  return {
    totalQualificationRecords,
    staffWithQualificationCount,
    staffWithoutQualificationCount,
    distribution
  };
}
