import type { PublicationType, Role, UserStatus } from "@prisma/client";

export interface PublicStatisticsDto {
  publicAcademicStaff: number;
  activeFaculties: number;
  activeDepartments: number;
  verifiedPublications: number;
}

export interface PublicQualificationSummaryDto {
  degree: string;
  fieldOfStudy: string;
  institution: string;
  year: number;
}

export interface PublicAcademicStaffCardDto {
  id: string;
  displayName: string;
  academicTitle: string | null;
  academicRank: string;
  department: {
    id: string;
    name: string;
    code: string;
  };
  faculty: {
    id: string;
    name: string;
    code: string;
  };
  photoUrl: string | null;
  qualifications: PublicQualificationSummaryDto[];
  specializations: string[];
  additionalSpecializationCount: number;
  researchInterests: Array<{
    id: string;
    name: string;
    slug: string;
  }>;
  additionalInterestCount: number;
  verifiedPublicationCount: number;
}

export interface PublicDepartmentSummaryDto {
  id: string;
  name: string;
  code: string;
}

export interface PublicFacultyCardDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  activeDepartmentCount: number;
  discoverableStaffCount: number;
  departments: PublicDepartmentSummaryDto[];
}

export interface PublicExpertiseAreaDto {
  name: string;
  discoverableStaffCount: number;
}

export interface PublicResearchAreaDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  discoverableStaffCount: number;
}

export interface PublicPublicationAuthorDto {
  displayName: string;
  kind: "INTERNAL" | "EXTERNAL";
  position: number;
  /**
   * Populated ONLY when an internal author's profile is currently publicly discoverable.
   * Private or inactive internal authors retain bibliographic displayName without a public link.
   */
  publicProfileId: string | null;
}

export interface PublicPublicationCardDto {
  id: string;
  title: string;
  publicationType: PublicationType;
  publicationYear: number | null;
  venue: string | null;
  abstractExcerpt: string | null;
  keywords: string[];
  verifiedAt: string | null;
  authors: PublicPublicationAuthorDto[];
}

export interface PublicHomepageDto {
  statistics: PublicStatisticsDto;
  academicStaff: PublicAcademicStaffCardDto[];
  faculties: PublicFacultyCardDto[];
  expertiseAreas: PublicExpertiseAreaDto[];
  researchAreas: PublicResearchAreaDto[];
  recentPublications: PublicPublicationCardDto[];
}

export interface PublicAcademicStaffRow {
  id: string;
  academicTitle: string | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
  academicRank: string;
  photoUrl: string | null;
  specializations: string[];
  department: {
    id: string;
    name: string;
    code: string;
    faculty: {
      id: string;
      name: string;
      code: string;
    };
  };
  qualifications: Array<{
    degree: string;
    fieldOfStudy: string;
    institution: string;
    year: number;
  }>;
  interests: Array<{
    area: {
      id: string;
      name: string;
      slug: string;
    };
  }>;
  verifiedPublicationCount: number;
}

export interface PublicPublicationRow {
  id: string;
  title: string;
  type: PublicationType;
  year: number | null;
  venue: string | null;
  abstract: string | null;
  keywords: string[];
  verifiedAt: Date | null;
  authors: Array<{
    name: string;
    staffId: string | null;
    position: number;
    staff: {
      id: string;
      academicTitle: string | null;
      firstName: string;
      middleName: string | null;
      lastName: string;
      isProfilePublic: boolean;
      user: {
        role: Role;
        status: UserStatus;
      };
    } | null;
  }>;
}

export interface PublicRepository {
  getHomepageData(): Promise<{
    statistics: PublicStatisticsDto;
    academicStaff: PublicAcademicStaffRow[];
    faculties: PublicFacultyCardDto[];
    expertiseAreas: PublicExpertiseAreaDto[];
    researchAreas: PublicResearchAreaDto[];
    recentPublications: PublicPublicationRow[];
  }>;
  findPublicStaffPhotoKey(staffId: string): Promise<string | null>;
}
