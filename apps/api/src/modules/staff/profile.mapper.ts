import { ClassificationSource, UserStatus } from "@prisma/client";
import { isValidProfilePhotoKey } from "../../integrations/storage/profile-photo.storage";
import { formatSelfPhotoUrl } from "../auth/auth.types";
import { calculateProfileCompleteness } from "./profile-completeness";
import { formatOrcidUrl } from "./profile-validators";
import type {
  CourseTaughtDto,
  ProfilePersistenceRecord,
  ProfilePublicEligibilityDto,
  PublicProfilePreviewDto,
  QualificationDto,
  SelfProfileDto,
  StaffAchievementDto,
  StaffExperienceDto,
  StaffResearchInterestDto
} from "./profile.types";
import { buildStaffDisplayName } from "./staff.types";

export function computePublicEligibility(record: {
  user: { status: UserStatus };
  isProfilePublic: boolean;
  publicEmail: boolean;
  publicOfficeLocation?: boolean;
}): ProfilePublicEligibilityDto {
  if (record.user.status !== UserStatus.ACTIVE) {
    return {
      isEligibleForPublicDirectory: false,
      effectiveEmailVisible: false,
      effectiveOfficeLocationVisible: false,
      reason: "Inactive or unactivated accounts are never eligible for public directory display."
    };
  }

  if (!record.isProfilePublic) {
    return {
      isEligibleForPublicDirectory: false,
      effectiveEmailVisible: false,
      effectiveOfficeLocationVisible: false,
      reason:
        "Your profile is currently private. Enable public profile visibility in settings when you want it to appear in the university's public academic staff directory."
    };
  }

  return {
    isEligibleForPublicDirectory: true,
    effectiveEmailVisible: record.publicEmail,
    effectiveOfficeLocationVisible: Boolean(record.publicOfficeLocation),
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

function mapCourses(rows: ProfilePersistenceRecord["coursesTaught"]): CourseTaughtDto[] {
  return [...rows]
    .sort((a, b) => (a.code ?? a.title).localeCompare(b.code ?? b.title))
    .map((course) => ({
      id: course.id,
      title: course.title,
      code: course.code,
      level: course.level,
      description: course.description,
      createdAt: course.createdAt.toISOString(),
      updatedAt: course.updatedAt.toISOString()
    }));
}

function mapExperiences(rows: ProfilePersistenceRecord["experiences"]): StaffExperienceDto[] {
  return [...rows]
    .sort(
      (a, b) =>
        Number(b.isCurrent) - Number(a.isCurrent) ||
        b.startYear - a.startYear ||
        (b.endYear ?? 0) - (a.endYear ?? 0)
    )
    .map((exp) => ({
      id: exp.id,
      role: exp.role,
      institution: exp.institution,
      category: exp.category,
      startYear: exp.startYear,
      endYear: exp.endYear,
      isCurrent: exp.isCurrent,
      description: exp.description,
      createdAt: exp.createdAt.toISOString(),
      updatedAt: exp.updatedAt.toISOString()
    }));
}

function mapAchievements(rows: ProfilePersistenceRecord["achievements"]): StaffAchievementDto[] {
  return [...rows]
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || b.createdAt.getTime() - a.createdAt.getTime())
    .map((ach) => ({
      id: ach.id,
      title: ach.title,
      issuer: ach.issuer,
      category: ach.category,
      year: ach.year,
      description: ach.description,
      createdAt: ach.createdAt.toISOString(),
      updatedAt: ach.updatedAt.toISOString()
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
  const coursesTaught = mapCourses(record.coursesTaught);
  const experiences = mapExperiences(record.experiences);
  const achievements = mapAchievements(record.achievements);
  const researchInterests = mapManualResearchInterests(record.interests);
  const hasPhoto = Boolean(record.photoKey && isValidProfilePhotoKey(record.photoKey));
  const photoUrl = hasPhoto ? formatSelfPhotoUrl(record.photoKey) : null;
  const publicEligibility = computePublicEligibility(record);

  const profileCompleteness = calculateProfileCompleteness({
    photoKey: record.photoKey,
    biography: record.biography,
    specializationCount: record.specializations.length,
    qualificationCount: qualifications.length,
    teachingInterestCount: record.teachingInterests.length,
    courseCount: coursesTaught.length,
    experienceCount: experiences.length,
    manualResearchInterestCount: researchInterests.length,
    orcid: record.orcid,
    googleScholarUrl: record.googleScholarUrl,
    websiteUrl: record.websiteUrl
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
      specializations: record.specializations,
      teachingInterests: record.teachingInterests,
      coursesTaught,
      experiences,
      achievements,
      orcid: record.orcid,
      orcidUrl: formatOrcidUrl(record.orcid),
      googleScholarUrl: record.googleScholarUrl,
      websiteUrl: record.websiteUrl,
      officeLocation: record.officeLocation,
      qualifications,
      researchInterests,
      verifiedPublicationCount: record.verifiedPublicationCount
    },
    preferences: {
      isProfilePublic: record.isProfilePublic,
      publicEmail: record.publicEmail,
      publicOfficeLocation: record.publicOfficeLocation
    },
    publicEligibility,
    profileCompleteness,
    updatedAt: record.updatedAt.toISOString()
  };
}

/**
 * Reusable safe public academic staff profile projection.
 * Excludes private/internal fields (userId, staffCode, auth metadata, invitation metadata)
 * and enforces effective email & office location visibility.
 */
export function toPublicProfilePreviewDto(
  record: ProfilePersistenceRecord
): PublicProfilePreviewDto {
  const eligibility = computePublicEligibility(record);
  const hasPhoto = Boolean(record.photoKey && isValidProfilePhotoKey(record.photoKey));
  const qualifications = mapQualifications(record.qualifications);
  const coursesTaught = mapCourses(record.coursesTaught);
  const experiences = mapExperiences(record.experiences);
  const achievements = mapAchievements(record.achievements);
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
    photoUrl: hasPhoto ? formatSelfPhotoUrl(record.photoKey) : null,
    biography: record.biography,
    specializations: record.specializations,
    teachingInterests: record.teachingInterests,
    coursesTaught: coursesTaught.map((c) => ({
      id: c.id,
      title: c.title,
      code: c.code,
      level: c.level,
      description: c.description
    })),
    experiences: experiences.map((e) => ({
      id: e.id,
      role: e.role,
      institution: e.institution,
      category: e.category,
      startYear: e.startYear,
      endYear: e.endYear,
      isCurrent: e.isCurrent,
      description: e.description
    })),
    achievements: achievements.map((a) => ({
      id: a.id,
      title: a.title,
      issuer: a.issuer,
      category: a.category,
      year: a.year,
      description: a.description
    })),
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
    verifiedPublicationCount: record.verifiedPublicationCount,
    orcid: record.orcid,
    orcidUrl: formatOrcidUrl(record.orcid),
    googleScholarUrl: record.googleScholarUrl,
    websiteUrl: record.websiteUrl,
    institutionalEmail: eligibility.effectiveEmailVisible ? record.user.email : null,
    officeLocation: eligibility.effectiveOfficeLocationVisible ? record.officeLocation : null
  };
}
