import type { PublicationType, Role, UserStatus } from "@prisma/client";
import { isStaffPubliclyDiscoverable } from "./public-eligibility";
import type { PublicStaffResearchSummaryDto } from "./public.types";

export interface VerifiedPublicationSummarySource {
  id: string;
  year: number | null;
  type: PublicationType;
  authors: ReadonlyArray<{
    staffId: string | null;
    staff: {
      id: string;
      isProfilePublic: boolean;
      user: {
        role: Role;
        status: UserStatus;
      };
    } | null;
  }>;
}

const MAX_TREND_SPAN_YEARS = 10;

/**
 * Computes basic descriptive individual research statistics strictly from unique VERIFIED
 * publications linked to the academic staff member through PublicationAuthor.
 *
 * - Never counts DRAFT, PENDING, or REJECTED records.
 * - Deduplicates by Publication.id so duplicate author entries can never inflate counts.
 * - Excludes the staff member themselves and any private/inactive internal co-authors from
 *   `publicCoAuthorCount` so private profile existence is never leaked.
 */
export function computePublicStaffResearchSummary(input: {
  staffId: string;
  declaredResearchInterestCount: number;
  verifiedPublications: ReadonlyArray<VerifiedPublicationSummarySource>;
}): PublicStaffResearchSummaryDto {
  const uniqueById = new Map<string, VerifiedPublicationSummarySource>();
  for (const pub of input.verifiedPublications) {
    if (!uniqueById.has(pub.id)) {
      uniqueById.set(pub.id, pub);
    }
  }

  const uniquePubs = Array.from(uniqueById.values());
  const yearCounts = new Map<number, number>();
  const typeCounts = new Map<PublicationType, number>();
  const publicCoAuthorIds = new Set<string>();

  for (const pub of uniquePubs) {
    if (typeof pub.year === "number" && Number.isInteger(pub.year)) {
      yearCounts.set(pub.year, (yearCounts.get(pub.year) ?? 0) + 1);
    }

    typeCounts.set(pub.type, (typeCounts.get(pub.type) ?? 0) + 1);

    for (const author of pub.authors) {
      if (
        author.staffId &&
        author.staffId !== input.staffId &&
        author.staff &&
        isStaffPubliclyDiscoverable(author.staff)
      ) {
        publicCoAuthorIds.add(author.staff.id);
      }
    }
  }

  // Build chronological year series, filling intermediate missing years with 0 (bounded to 10-year window)
  const years = Array.from(yearCounts.keys()).sort((a, b) => a - b);
  const publicationsByYear: Array<{ year: number; count: number }> = [];
  if (years.length > 0) {
    const maxYear = years[years.length - 1]!;
    const minYear = Math.max(years[0]!, maxYear - (MAX_TREND_SPAN_YEARS - 1));
    for (let y = minYear; y <= maxYear; y += 1) {
      publicationsByYear.push({ year: y, count: yearCounts.get(y) ?? 0 });
    }
  }

  const publicationsByType = Array.from(typeCounts.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));

  return {
    verifiedPublicationCount: uniquePubs.length,
    publicationsByYear,
    publicationsByType,
    publicCoAuthorCount: publicCoAuthorIds.size,
    declaredResearchInterestCount: input.declaredResearchInterestCount
  };
}
