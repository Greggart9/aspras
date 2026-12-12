import { isValidProfilePhotoKey } from "../../integrations/storage/profile-photo.storage";
import { buildStaffDisplayName } from "../staff/staff.types";
import {
  isStaffPubliclyDiscoverable,
  PUBLIC_HOMEPAGE_LIMITS
} from "./public-eligibility";
import type {
  PublicPublicationCardDto,
  PublicPublicationRow,
  PublicResearcherCardDto,
  PublicResearcherRow
} from "./public.types";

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

export function toPublicResearcherCardDto(row: PublicResearcherRow): PublicResearcherCardDto {
  const sortedInterests = [...row.interests]
    .map((entry) => entry.area)
    .sort((a, b) => a.name.localeCompare(b.name));

  const visibleInterests = sortedInterests.slice(0, PUBLIC_HOMEPAGE_LIMITS.researchInterestsPerCard);
  const additionalInterestCount = Math.max(0, sortedInterests.length - visibleInterests.length);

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
    abstractExcerpt: buildAbstractExcerpt(row.abstract),
    keywords: row.keywords.slice(0, PUBLIC_HOMEPAGE_LIMITS.keywordsPerPublicationCard),
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    authors: orderedAuthors
  };
}
