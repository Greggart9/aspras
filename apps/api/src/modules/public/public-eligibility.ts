import { ClassificationSource, Role, UserStatus, type Prisma } from "@prisma/client";
import { VERIFIED_PUBLICATION_WHERE } from "../publications/publication-eligibility";

export const PUBLIC_HOMEPAGE_LIMITS = {
  academicStaff: 6,
  faculties: 6,
  expertiseAreas: 8,
  researchAreas: 8,
  recentPublications: 6,
  qualificationsPerCard: 2,
  specializationsPerCard: 3,
  researchInterestsPerCard: 3,
  keywordsPerPublicationCard: 4,
  abstractExcerptMaxChars: 220
} as const;

/**
 * Reusable Prisma filter for academic staff profiles eligible for public discovery
 * (homepage, Phase 11 directory, and public media delivery).
 * Matches computePublicEligibility(): ACTIVE STAFF user with isProfilePublic = true.
 * Staff with zero verified publications remain fully eligible.
 */
export const PUBLIC_ACADEMIC_STAFF_WHERE: Prisma.AcademicStaffWhereInput = {
  isProfilePublic: true,
  user: {
    role: Role.STAFF,
    status: UserStatus.ACTIVE
  }
};

/** @deprecated Prefer PUBLIC_ACADEMIC_STAFF_WHERE. */
export const PUBLIC_RESEARCHER_WHERE = PUBLIC_ACADEMIC_STAFF_WHERE;

export const PUBLIC_ACTIVE_FACULTY_WHERE: Prisma.FacultyWhereInput = {
  isActive: true
};

export const PUBLIC_ACTIVE_DEPARTMENT_WHERE: Prisma.DepartmentWhereInput = {
  isActive: true,
  faculty: {
    isActive: true
  }
};

export const PUBLIC_CONFIRMED_MANUAL_INTEREST_WHERE: Prisma.StaffResearchInterestWhereInput = {
  source: ClassificationSource.MANUAL,
  isConfirmed: true,
  area: {
    isActive: true
  }
};

export { VERIFIED_PUBLICATION_WHERE };

export function isStaffPubliclyDiscoverable(staff: {
  isProfilePublic: boolean;
  user: { role: Role; status: UserStatus };
}): boolean {
  return (
    staff.isProfilePublic &&
    staff.user.role === Role.STAFF &&
    staff.user.status === UserStatus.ACTIVE
  );
}
