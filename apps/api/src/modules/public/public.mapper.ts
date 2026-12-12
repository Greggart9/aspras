import { normalizeDoi } from "../../utils/normalization";
import { isValidProfilePhotoKey } from "../../integrations/storage/profile-photo.storage";
import { formatOrcidUrl } from "../staff/profile-validators";
import { buildStaffDisplayName } from "../staff/staff.types";
import {
  isStaffPubliclyDiscoverable,
  PUBLIC_HOMEPAGE_LIMITS
} from "./public-eligibility";
import type {
  PublicAcademicStaffCardDto,
  PublicAcademicStaffRow,
  PublicExpertiseAreaDto,
  PublicPublicationCardDto,
  PublicPublicationDetailAuthorDto,
  PublicPublicationDetailDto,
  PublicPublicationDetailRow,
  PublicPublicationRow,
  PublicStaffProfileDto,
  PublicStaffProfileRow
} from "./public.types";
import { calculatePagination } from "../../utils/pagination";

export function formatPublicStaffPhotoUrl(
  staffId: string,
  photoKey: string | null | undefined
): string | null {
  if (!photoKey || !isValidProfilePhotoKey(photoKey)) {
    return null;
  }
  const tag = photoKey.replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
  return tag
    ? `/api/v1/public/staff/${staffId}/photo?v=${tag}`
    : `/api/v1/public/staff/${staffId}/photo`;
}

export function buildAbstractExcerpt(
  abstract: string | null | undefined,
  maxChars = PUBLIC_HOMEPAGE_LIMITS.abstractExcerptMaxChars
): string | null {
  if (!abstract) return null;
  const clean = abstract.trim().replace(/\s+/g, " ");
  if (!clean) return null;
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars).replace(/\s+\S*$/, "").trim();
  return `${sliced || clean.slice(0, maxChars).trim()}…`;
}

export function aggregatePublicExpertiseAreas(
  staffRows: ReadonlyArray<{ specializations: string[] }>,
  limit?: number
): PublicExpertiseAreaDto[] {
  const counts = new Map<string, { name: string; count: number }>();

  for (const row of staffRows) {
    const seenForStaff = new Set<string>();
    for (const raw of row.specializations) {
      const normalized = raw.trim().replace(/\s+/g, " ");
      if (!normalized) continue;
      const key = normalized.toLowerCase();
      if (seenForStaff.has(key)) continue;
      seenForStaff.add(key);

      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, { name: normalized, count: 1 });
      }
    }
  }

  const sorted = Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .map((entry) => ({
      name: entry.name,
      discoverableStaffCount: entry.count
    }));

  return limit !== undefined ? sorted.slice(0, limit) : sorted;
}

export function toPublicAcademicStaffCardDto(
  row: PublicAcademicStaffRow
): PublicAcademicStaffCardDto {
  const sortedInterests = [...row.interests]
    .map((entry) => entry.area)
    .sort((a, b) => a.name.localeCompare(b.name));

  const visibleInterests = sortedInterests.slice(
    0,
    PUBLIC_HOMEPAGE_LIMITS.researchInterestsPerCard
  );
  const additionalInterestCount = Math.max(0, sortedInterests.length - visibleInterests.length);

  const visibleSpecializations = row.specializations.slice(
    0,
    PUBLIC_HOMEPAGE_LIMITS.specializationsPerCard
  );
  const additionalSpecializationCount = Math.max(
    0,
    row.specializations.length - visibleSpecializations.length
  );

  const visibleQualifications = row.qualifications
    .slice(0, PUBLIC_HOMEPAGE_LIMITS.qualificationsPerCard)
    .map((q) => ({
      degree: q.degree,
      fieldOfStudy: q.fieldOfStudy,
      institution: q.institution,
      year: q.year
    }));

  return {
    id: row.id,
    displayName: buildStaffDisplayName(row),
    academicTitle: row.academicTitle,
    academicRank: row.academicRank,
    department: {
      id: row.department.id,
      name: row.department.name,
      code: row.department.code
    },
    faculty: {
      id: row.department.faculty.id,
      name: row.department.faculty.name,
      code: row.department.faculty.code
    },
    photoUrl: formatPublicStaffPhotoUrl(row.id, row.photoUrl),
    qualifications: visibleQualifications,
    specializations: visibleSpecializations,
    additionalSpecializationCount,
    researchInterests: visibleInterests,
    additionalInterestCount,
    verifiedPublicationCount: row.verifiedPublicationCount
  };
}

export function toPublicPublicationCardDto(row: PublicPublicationRow): PublicPublicationCardDto {
  const orderedAuthors = [...row.authors]
    .sort((a, b) => a.position - b.position)
    .map((author) => {
      const isInternal = author.staffId !== null && author.staff !== null;
      const isPublicLinkEligible =
        isInternal && author.staff !== null && isStaffPubliclyDiscoverable(author.staff);

      return {
        displayName:
          isInternal && author.staff ? buildStaffDisplayName(author.staff) : author.name,
        kind: (isInternal ? "INTERNAL" : "EXTERNAL") as "INTERNAL" | "EXTERNAL",
        position: author.position,
        publicProfileId: isPublicLinkEligible ? author.staff!.id : null
      };
    });

  return {
    id: row.id,
    title: row.title,
    publicationType: row.type,
    publicationYear: row.year,
    venue: row.venue,
    doi: row.doi,
    publicationUrl: row.url,
    abstractExcerpt: buildAbstractExcerpt(row.abstract),
    keywords: row.keywords.slice(0, PUBLIC_HOMEPAGE_LIMITS.keywordsPerPublicationCard),
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    authors: orderedAuthors
  };
}

export function toPublicStaffProfileDto(
  row: PublicStaffProfileRow,
  initialPublicationLimit: number
): PublicStaffProfileDto {
  const eligible = isStaffPubliclyDiscoverable(row);
  const sortedInterests = [...row.interests]
    .map((entry) => entry.area)
    .sort((a, b) => a.name.localeCompare(b.name));

  const { meta } = calculatePagination(1, initialPublicationLimit, row.initialPublications.total);

  return {
    id: row.id,
    displayName: buildStaffDisplayName(row),
    academicTitle: row.academicTitle,
    firstName: row.firstName,
    middleName: row.middleName,
    lastName: row.lastName,
    academicRank: row.academicRank,
    department: {
      id: row.department.id,
      name: row.department.name,
      code: row.department.code
    },
    faculty: {
      id: row.department.faculty.id,
      name: row.department.faculty.name,
      code: row.department.faculty.code
    },
    photoUrl: formatPublicStaffPhotoUrl(row.id, row.photoUrl),
    biography: row.biography,
    specializations: row.specializations,
    teachingInterests: row.teachingInterests,
    qualifications: row.qualifications,
    coursesTaught: row.coursesTaught,
    experiences: row.experiences,
    achievements: row.achievements,
    researchInterests: sortedInterests,
    publicationDerivedResearchAreas: [...(row.publicationDerivedResearchAreas ?? [])].sort(
      (a, b) =>
        b.verifiedPublicationCount - a.verifiedPublicationCount || a.name.localeCompare(b.name)
    ),
    professionalLinks: {
      orcid: row.orcid,
      orcidUrl: formatOrcidUrl(row.orcid),
      googleScholarUrl: row.scholarUrl,
      websiteUrl: row.websiteUrl
    },
    contact: {
      institutionalEmail: eligible && row.publicEmail ? row.user.email : null,
      officeLocation: eligible && row.publicOfficeLocation ? row.officeLocation : null
    },
    researchSummary: row.researchSummary,
    publications: {
      items: row.initialPublications.items.map(toPublicPublicationCardDto),
      meta: {
        ...meta,
        hasNextPage: meta.page < meta.totalPages,
        hasPreviousPage: meta.page > 1
      }
    }
  };
}

export function formatSafeDoiUrl(doi: string | null | undefined): string | null {
  if (!doi) return null;
  const normalized = normalizeDoi(doi);
  if (!/^10\.\d{4,9}\/\S+$/.test(normalized)) {
    return null;
  }
  return `https://doi.org/${encodeURI(normalized)}`;
}

export function toPublicPublicationDetailDto(
  row: PublicPublicationDetailRow
): PublicPublicationDetailDto {
  const orderedAuthors: PublicPublicationDetailAuthorDto[] = [...row.authors]
    .sort((a, b) => a.position - b.position)
    .map((author) => {
      const isInternal = author.staffId !== null && author.staff !== null;
      const isPublicEligible =
        isInternal && author.staff !== null && isStaffPubliclyDiscoverable(author.staff);

      if (isInternal && author.staff) {
        return {
          displayName: buildStaffDisplayName(author.staff),
          kind: "INTERNAL",
          position: author.position,
          isCorresponding: author.isCorresponding,
          affiliation: null,
          publicProfileId: isPublicEligible ? author.staff.id : null,
          academicRank: isPublicEligible ? author.staff.academicRank : null,
          department: isPublicEligible
            ? {
                id: author.staff.department.id,
                name: author.staff.department.name,
                code: author.staff.department.code
              }
            : null,
          faculty: isPublicEligible
            ? {
                id: author.staff.department.faculty.id,
                name: author.staff.department.faculty.name,
                code: author.staff.department.faculty.code
              }
            : null,
          photoUrl: isPublicEligible
            ? formatPublicStaffPhotoUrl(author.staff.id, author.staff.photoUrl)
            : null
        };
      }

      return {
        displayName: author.name,
        kind: "EXTERNAL",
        position: author.position,
        isCorresponding: author.isCorresponding,
        affiliation: author.affiliation,
        publicProfileId: null,
        academicRank: null,
        department: null,
        faculty: null,
        photoUrl: null
      };
    });

  const sortedAreas = [...row.researchAreas]
    .map((entry) => ({
      id: entry.area.id,
      name: entry.area.name,
      slug: entry.area.slug,
      source: entry.source ?? "MANUAL"
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const authorKeywordSet = new Set(row.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean));
  const seenExtracted = new Set<string>();
  const extractedKeywords: string[] = [];
  for (const phrase of row.confirmedExtractedKeywords ?? []) {
    const norm = phrase.trim().toLowerCase();
    if (!norm || authorKeywordSet.has(norm) || seenExtracted.has(norm)) continue;
    seenExtracted.add(norm);
    extractedKeywords.push(phrase.trim());
  }

  return {
    id: row.id,
    title: row.title,
    abstract: row.abstract,
    publicationType: row.type,
    publicationYear: row.year,
    venue: row.venue,
    doi: row.doi,
    doiUrl: formatSafeDoiUrl(row.doi),
    publicationUrl: row.url,
    keywords: row.keywords,
    extractedKeywords,
    researchAreas: sortedAreas,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    authors: orderedAuthors,
    relatedPublications: row.relatedPublications.map(toPublicPublicationCardDto)
  };
}
