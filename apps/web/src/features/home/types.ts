import type { PublicationType } from "@/features/publications/constants";

export interface PublicStatistics {
  publicAcademicStaff: number;
  activeFaculties: number;
  activeDepartments: number;
  verifiedPublications: number;
}

export interface PublicQualificationSummary {
  degree: string;
  fieldOfStudy: string;
  institution: string;
  year: number;
}

export interface PublicAcademicStaffCardData {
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
  qualifications: PublicQualificationSummary[];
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

export interface PublicDepartmentSummary {
  id: string;
  name: string;
  code: string;
}

export interface PublicFacultyCardData {
  id: string;
  name: string;
  code: string;
  description: string | null;
  activeDepartmentCount: number;
  discoverableStaffCount: number;
  departments: PublicDepartmentSummary[];
}

export interface PublicExpertiseArea {
  name: string;
  discoverableStaffCount: number;
}

export interface PublicResearchArea {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  discoverableStaffCount: number;
}

export interface PublicPublicationAuthor {
  displayName: string;
  kind: "INTERNAL" | "EXTERNAL";
  position: number;
  publicProfileId: string | null;
}

export interface PublicPublicationCardData {
  id: string;
  title: string;
  publicationType: PublicationType;
  publicationYear: number | null;
  venue: string | null;
  abstractExcerpt: string | null;
  keywords: string[];
  verifiedAt: string | null;
  authors: PublicPublicationAuthor[];
}

export interface PublicHomepageData {
  statistics: PublicStatistics;
  academicStaff: PublicAcademicStaffCardData[];
  faculties: PublicFacultyCardData[];
  expertiseAreas: PublicExpertiseArea[];
  researchAreas: PublicResearchArea[];
  recentPublications: PublicPublicationCardData[];
}
