import type { PublicationType } from "@/features/publications/constants";
import type {
  PublicAcademicStaffCardData,
  PublicExpertiseArea,
  PublicPublicationCardData,
  PublicResearchArea
} from "@/features/home/types";
import type { AchievementCategory, ExperienceCategory } from "@/features/profile/types";

export type PublicStaffSortOption = "relevance" | "name_asc" | "name_desc";
export type PublicStaffSearchMode = "standard" | "intelligent";

export type PublicStaffSearchFallbackReason =
  | "INTELLIGENCE_UNAVAILABLE"
  | "INTELLIGENCE_TIMEOUT"
  | "MODEL_NOT_READY"
  | "INCOMPATIBLE_MODEL"
  | "INTELLIGENCE_ERROR";

export interface PublicStaffSearchMetadata {
  requestedMode: PublicStaffSearchMode;
  effectiveMode: PublicStaffSearchMode;
  fallbackUsed: boolean;
  fallbackReason?: PublicStaffSearchFallbackReason;
  candidatePoolTruncated: boolean;
  countType: "exact_matches" | "retrieved_candidates";
}

export interface PublicStaffDirectoryParams {
  q?: string;
  mode?: PublicStaffSearchMode;
  facultyId?: string;
  departmentId?: string;
  rank?: string;
  specialization?: string;
  researchArea?: string;
  publicationResearchAreaId?: string;
  sort?: PublicStaffSortOption;
  page?: number;
  limit?: number;
}

export interface PublicStaffDirectoryMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  sort: PublicStaffSortOption;
}

export interface PublicStaffDirectoryResponse {
  items: PublicAcademicStaffCardData[];
  meta: PublicStaffDirectoryMeta;
  totalPublicStaff: number;
  search?: PublicStaffSearchMetadata;
}

export interface PublicFilterDepartmentOption {
  id: string;
  name: string;
  code: string;
  facultyId: string;
  discoverableStaffCount: number;
}

export interface PublicFilterFacultyOption {
  id: string;
  name: string;
  code: string;
  discoverableStaffCount: number;
  departments: PublicFilterDepartmentOption[];
}

export interface PublicFilterRankOption {
  rank: string;
  discoverableStaffCount: number;
}

export interface PublicStaffFilterOptions {
  countScope: "overall_public_directory";
  faculties: PublicFilterFacultyOption[];
  ranks: PublicFilterRankOption[];
  specializations: PublicExpertiseArea[];
  researchAreas: PublicResearchArea[];
}

export interface PublicStaffResearchSummary {
  verifiedPublicationCount: number;
  publicationsByYear: Array<{ year: number; count: number }>;
  publicationsByType: Array<{ type: PublicationType; count: number }>;
  publicCoAuthorCount: number;
  declaredResearchInterestCount: number;
}

export interface PublicStaffPublicationsMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PublicStaffPublicationsResponse {
  items: PublicPublicationCardData[];
  meta: PublicStaffPublicationsMeta;
}

export interface PublicStaffProfile {
  id: string;
  displayName: string;
  academicTitle: string | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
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
  biography: string | null;
  specializations: string[];
  teachingInterests: string[];
  qualifications: Array<{
    id: string;
    degree: string;
    fieldOfStudy: string;
    institution: string;
    year: number;
    description: string | null;
  }>;
  coursesTaught: Array<{
    id: string;
    title: string;
    code: string | null;
    level: string | null;
    description: string | null;
  }>;
  experiences: Array<{
    id: string;
    role: string;
    institution: string;
    category: ExperienceCategory;
    startYear: number;
    endYear: number | null;
    isCurrent: boolean;
    description: string | null;
  }>;
  achievements: Array<{
    id: string;
    title: string;
    issuer: string;
    category: AchievementCategory;
    year: number | null;
    description: string | null;
  }>;
  researchInterests: Array<{
    id: string;
    name: string;
    slug: string;
  }>;
  publicationDerivedResearchAreas?: Array<{
    id: string;
    name: string;
    slug: string;
    verifiedPublicationCount: number;
  }>;
  professionalLinks: {
    orcid: string | null;
    orcidUrl: string | null;
    googleScholarUrl: string | null;
    websiteUrl: string | null;
  };
  contact: {
    institutionalEmail: string | null;
    officeLocation: string | null;
  };
  researchSummary: PublicStaffResearchSummary;
  publications: PublicStaffPublicationsResponse;
}
