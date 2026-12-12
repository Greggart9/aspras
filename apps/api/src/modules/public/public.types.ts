import type { PublicationType, Role, UserStatus } from "@prisma/client";

export interface PublicStatisticsDto {
  discoverableResearchers: number;
  verifiedPublications: number;
  activeFaculties: number;
  activeDepartments: number;
}

export interface PublicResearchAreaDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  discoverableResearcherCount: number;
}

export interface PublicResearcherCardDto {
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
  researchInterests: Array<{
    id: string;
    name: string;
    slug: string;
  }>;
  additionalInterestCount: number;
  verifiedPublicationCount: number;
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

export interface PublicFacultyCardDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  activeDepartmentCount: number;
  discoverableResearcherCount: number;
}

export interface PublicHomepageDto {
  statistics: PublicStatisticsDto;
  researchAreas: PublicResearchAreaDto[];
  featuredResearchers: PublicResearcherCardDto[];
  recentPublications: PublicPublicationCardDto[];
  faculties: PublicFacultyCardDto[];
}

export interface PublicResearcherRow {
  id: string;
  academicTitle: string | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
  academicRank: string;
  photoUrl: string | null;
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
    researchAreas: PublicResearchAreaDto[];
    featuredResearchers: PublicResearcherRow[];
    recentPublications: PublicPublicationRow[];
    faculties: PublicFacultyCardDto[];
  }>;
  findPublicStaffPhotoKey(staffId: string): Promise<string | null>;
}
