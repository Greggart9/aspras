import { ClassificationSource, UserStatus } from "@prisma/client";
import { isValidProfilePhotoKey } from "../../integrations/storage/profile-photo.storage";
import { formatSelfPhotoUrl } from "../auth/auth.types";
import { calculateProfileCompleteness } from "./profile-completeness";
import { formatOrcidUrl } from "./profile-validators";
import type {
  ProfilePersistenceRecord,
  ProfilePublicEligibilityDto,
  PublicProfilePreviewDto,
  QualificationDto,
  SelfProfileDto,
  StaffResearchInterestDto
} from "./profile.types";
import { buildStaffDisplayName } from "./staff.types";

export function computePublicEligibility(record: {
  user: { status: UserStatus };
  isProfilePublic: boolean;
  publicEmail: boolean;
}): ProfilePublicEligibilityDto {
  if (record.user.status !== UserStatus.ACTIVE) {
    return {
      isEligibleForPublicDirectory: false,
      effectiveEmailVisible: false,
      reason: "Inactive or unactivated accounts are never eligible for public directory display."
    };
  }

  if (!record.isProfilePublic) {
    return {
      isEligibleForPublicDirectory: false,
      effectiveEmailVisible: false,
      reason:
        "Your profile is currently private. Enable public profile visibility in settings when you want it to appear in the future public directory."
    };
  }

  return {
    isEligibleForPublicDirectory: true,
    effectiveEmailVisible: record.publicEmail,
    reason: null
  };
}

function mapQualifications(
  rows: ProfilePersistenceRecord["qualifications"]
): QualificationDto[] {
  return [...rows]
    .sort((a, b) => b.year - a.year || b.createdAt.getTime() - a.createdAt.getTime())
    .map((q) => ({
      id: q.id,
      degree: q.degree,
      fieldOfStudy: q.fieldOfStudy,
      institution: q.institution,
      year: q.year,
      description: q.description,
      createdAt: q.createdAt.toISOString(),
      updatedAt: q.updatedAt.toISOString()
    }));
}

function mapManualResearchInterests(
  rows: ProfilePersistenceRecord["interests"]
): StaffResearchInterestDto[] {
  return rows
    .filter(
      (interest) =>
        interest.source === ClassificationSource.MANUAL &&
        interest.isConfirmed &&
        interest.area.isActive
    )
    .sort((a, b) => a.area.name.localeCompare(b.area.name))
    .map((interest) => ({
      areaId: interest.areaId,
      name: interest.area.name,
      slug: interest.area.slug,
      description: interest.area.description,
      source: interest.source,
      isConfirmed: interest.isConfirmed
    }));
}

export function toSelfProfileDto(record: ProfilePersistenceRecord): SelfProfileDto {
  const qualifications = mapQualifications(record.qualifications);
  const researchInterests = mapManualResearchInterests(record.interests);
  const hasPhoto = Boolean(record.photoKey && isValidProfilePhotoKey(record.photoKey));
  const photoUrl = hasPhoto ? formatSelfPhotoUrl(record.photoKey) : null;
  const publicEligibility = computePublicEligibility(record);

  const profileCompleteness = calculateProfileCompleteness({
    photoKey: record.photoKey,
    biography: record.biography,
    qualificationCount: qualifications.length,
    manualResearchInterestCount: researchInterests.length,
    orcid: record.orcid,
    googleScholarUrl: record.googleScholarUrl
  });

  return {
    id: record.id,
    displayName: buildStaffDisplayName(record),
    officialInfo: {
      staffCode: record.staffCode,
      academicTitle: record.academicTitle,
      firstName: record.firstName,
      middleName: record.middleName,
      lastName: record.lastName,
      email: record.user.email,
      academicRank: record.academicRank,
      department: {
        id: record.department.id,
        name: record.department.name,
        code: record.department.code,
        status: record.department.isActive ? "active" : "archived"
      },
      faculty: {
        id: record.department.faculty.id,
        name: record.department.faculty.name,
        code: record.department.faculty.code,
        status: record.department.faculty.isActive ? "active" : "archived"
      },
      accountStatus: record.user.status
    },
    professionalInfo: {
      biography: record.biography,
      hasPhoto,
      photoUrl,
      orcid: record.orcid,
      orcidUrl: formatOrcidUrl(record.orcid),
      googleScholarUrl: record.googleScholarUrl,
      qualifications,
      researchInterests
    },
    preferences: {
      isProfilePublic: record.isProfilePublic,
      publicEmail: record.publicEmail
    },
    publicEligibility,
    profileCompleteness,
    updatedAt: record.updatedAt.toISOString()
  };
}

/**
 * Reusable safe public-profile projection.
 * Excludes private/internal fields (userId, staffCode, auth metadata, invitation metadata)
 * and enforces effective email visibility (requires ACTIVE account + public profile + publicEmail).
 */
export function toPublicProfilePreviewDto(
  record: ProfilePersistenceRecord
): PublicProfilePreviewDto {
  const eligibility = computePublicEligibility(record);
  const hasPhoto = Boolean(record.photoKey && isValidProfilePhotoKey(record.photoKey));
  const qualifications = mapQualifications(record.qualifications);
  const researchInterests = mapManualResearchInterests(record.interests);

  return {
    isPreview: true,
    isPubliclyEligible: eligibility.isEligibleForPublicDirectory,
    publicEligibilityReason: eligibility.reason,
    displayName: buildStaffDisplayName(record),
    academicTitle: record.academicTitle,
    academicRank: record.academicRank,
    department: {
      name: record.department.name,
      code: record.department.code
    },
    faculty: {
      name: record.department.faculty.name,
      code: record.department.faculty.code
    },
    // Owner preview reuses the authenticated self-photo route; Phase 11 will serve eligible public photos separately.
    photoUrl: hasPhoto ? formatSelfPhotoUrl(record.photoKey) : null,
    biography: record.biography,
    qualifications: qualifications.map((q) => ({
      id: q.id,
      degree: q.degree,
      fieldOfStudy: q.fieldOfStudy,
      institution: q.institution,
      year: q.year,
      description: q.description
    })),
    researchInterests: researchInterests.map((item) => ({
      areaId: item.areaId,
      name: item.name,
      slug: item.slug
    })),
    orcid: record.orcid,
    orcidUrl: formatOrcidUrl(record.orcid),
    googleScholarUrl: record.googleScholarUrl,
    institutionalEmail: eligibility.effectiveEmailVisible ? record.user.email : null
  };
}
