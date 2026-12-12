import type {
  AchievementCategory,
  ClassificationSource,
  ExperienceCategory,
  PublicationType,
  Role,
  UserStatus
} from "@prisma/client";
import type { PaginationMeta } from "../../types/api";
import type { StaffMatchEvidenceItem } from "../search/match-explanation.service";
import type { AcademicRank } from "../staff/staff.constants";
import type {
  PublicPublicationSortOption,
  PublicStaffSearchMode,
  PublicStaffSortOption
} from "./public.schema";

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
  matchEvidence?: StaffMatchEvidenceItem[];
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
  doi: string | null;
  publicationUrl: string | null;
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

// Phase 11 — Public Staff Directory & Comprehensive Profile DTOs

export interface PublicStaffDirectoryParams {
  q?: string;
  mode?: PublicStaffSearchMode;
  facultyId?: string;
  departmentId?: string;
  rank?: AcademicRank;
  specialization?: string;
  researchArea?: string;
  publicationResearchAreaId?: string;
  sort: PublicStaffSortOption;
  page: number;
  limit: number;
}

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

export interface PublicStaffDirectoryMeta extends PaginationMeta {
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  sort: PublicStaffSortOption;
}

export interface PublicStaffDirectoryResult {
  items: PublicAcademicStaffCardDto[];
  meta: PublicStaffDirectoryMeta;
  totalPublicStaff: number;
  search: PublicStaffSearchMetadata;
}

export interface PublicStaffSearchHydrationRow extends PublicAcademicStaffRow {
  teachingInterests: string[];
  allQualifications: Array<{
    degree: string;
    fieldOfStudy: string;
    institution: string;
    year: number;
  }>;
  coursesTaught: Array<{
    title: string;
    code: string | null;
  }>;
  experiences: Array<{
    role: string;
    institution: string;
  }>;
  verifiedPublications: Array<{
    title: string;
    keywords: string[];
    confirmedResearchAreas: string[];
    confirmedExtractedKeywords: string[];
  }>;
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
  rank: AcademicRank;
  discoverableStaffCount: number;
}

export interface PublicStaffFilterOptionsDto {
  /** Counts represent overall publicly discoverable directory totals (unconstrained by active query). */
  countScope: "overall_public_directory";
  faculties: PublicFilterFacultyOption[];
  ranks: PublicFilterRankOption[];
  specializations: PublicExpertiseAreaDto[];
  researchAreas: PublicResearchAreaDto[];
}

export interface PublicStaffResearchSummaryDto {
  verifiedPublicationCount: number;
  publicationsByYear: Array<{ year: number; count: number }>;
  publicationsByType: Array<{ type: PublicationType; count: number }>;
  /** Count of distinct OTHER currently publicly discoverable internal co-authors on verified publications. */
  publicCoAuthorCount: number;
  declaredResearchInterestCount: number;
}

export interface PublicStaffProfileDto {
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
  /** Distinct verified publications authored/co-authored by this staff member grouped by confirmed research area. */
  publicationDerivedResearchAreas: Array<{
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
  researchSummary: PublicStaffResearchSummaryDto;
  publications: {
    items: PublicPublicationCardDto[];
    meta: PaginationMeta & {
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    };
  };
}

export interface PublicStaffPublicationsResult {
  items: PublicPublicationCardDto[];
  meta: PaginationMeta & {
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

// Phase 12 — Public Research Publication Directory & Detail DTOs

export interface PublicPublicationDirectoryParams {
  q?: string;
  type?: PublicationType;
  year?: number;
  fromYear?: number;
  toYear?: number;
  facultyId?: string;
  departmentId?: string;
  authorId?: string;
  researchArea?: string;
  sort: PublicPublicationSortOption;
  page: number;
  limit: number;
}

export interface PublicPublicationDirectoryMeta extends PaginationMeta {
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  sort: PublicPublicationSortOption;
}

export interface PublicPublicationActiveAuthorDto {
  id: string;
  displayName: string;
  academicRank: string;
}

export interface PublicPublicationDirectoryResult {
  items: PublicPublicationCardDto[];
  meta: PublicPublicationDirectoryMeta;
  totalVerifiedPublications: number;
  activeAuthor: PublicPublicationActiveAuthorDto | null;
}

export interface PublicPublicationFilterTypeOption {
  type: PublicationType;
  verifiedPublicationCount: number;
}

export interface PublicPublicationFilterYearOption {
  year: number;
  verifiedPublicationCount: number;
}

export interface PublicPublicationFilterDepartmentOption {
  id: string;
  name: string;
  code: string;
  facultyId: string;
  verifiedPublicationCount: number;
}

export interface PublicPublicationFilterFacultyOption {
  id: string;
  name: string;
  code: string;
  verifiedPublicationCount: number;
  departments: PublicPublicationFilterDepartmentOption[];
}

export interface PublicPublicationFilterResearchAreaOption {
  id: string;
  name: string;
  slug: string;
  verifiedPublicationCount: number;
}

export interface PublicPublicationFilterOptionsDto {
  /** Counts represent overall unique verified publications (organizational counts reflect publicly eligible internal authors). */
  countScope: "overall_verified_publications";
  types: PublicPublicationFilterTypeOption[];
  years: PublicPublicationFilterYearOption[];
  faculties: PublicPublicationFilterFacultyOption[];
  researchAreas: PublicPublicationFilterResearchAreaOption[];
}

export interface PublicPublicationDetailAuthorDto {
  displayName: string;
  kind: "INTERNAL" | "EXTERNAL";
  position: number;
  isCorresponding: boolean;
  /** External author affiliation only; private internal affiliations are never exposed. */
  affiliation: string | null;
  publicProfileId: string | null;
  academicRank: string | null;
  department: {
    id: string;
    name: string;
    code: string;
  } | null;
  faculty: {
    id: string;
    name: string;
    code: string;
  } | null;
  photoUrl: string | null;
}

export interface PublicPublicationDetailDto {
  id: string;
  title: string;
  abstract: string | null;
  publicationType: PublicationType;
  publicationYear: number | null;
  venue: string | null;
  doi: string | null;
  doiUrl: string | null;
  publicationUrl: string | null;
  keywords: string[];
  extractedKeywords: string[];
  researchAreas: Array<{
    id: string;
    name: string;
    slug: string;
    source: ClassificationSource;
  }>;
  verifiedAt: string | null;
  authors: PublicPublicationDetailAuthorDto[];
  relatedPublications: PublicPublicationCardDto[];
}

export interface PublicPublicationDetailRow {
  id: string;
  title: string;
  abstract: string | null;
  type: PublicationType;
  year: number | null;
  venue: string | null;
  doi: string | null;
  url: string | null;
  keywords: string[];
  verifiedAt: Date | null;
  authors: Array<{
    name: string;
    affiliation: string | null;
    staffId: string | null;
    position: number;
    isCorresponding: boolean;
    staff: {
      id: string;
      academicTitle: string | null;
      firstName: string;
      middleName: string | null;
      lastName: string;
      academicRank: string;
      photoUrl: string | null;
      isProfilePublic: boolean;
      user: {
        role: Role;
        status: UserStatus;
      };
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
    } | null;
  }>;
  researchAreas: Array<{
    source?: ClassificationSource;
    area: {
      id: string;
      name: string;
      slug: string;
    };
  }>;
  confirmedExtractedKeywords?: string[];
  relatedPublications: PublicPublicationRow[];
}

// Persistence row interfaces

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
  doi: string | null;
  url: string | null;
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

export interface PublicStaffProfileRow {
  id: string;
  academicTitle: string | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
  academicRank: string;
  biography: string | null;
  photoUrl: string | null;
  specializations: string[];
  teachingInterests: string[];
  orcid: string | null;
  scholarUrl: string | null;
  websiteUrl: string | null;
  officeLocation: string | null;
  isProfilePublic: boolean;
  publicEmail: boolean;
  publicOfficeLocation: boolean;
  user: {
    email: string;
    role: Role;
    status: UserStatus;
  };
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
  interests: Array<{
    area: {
      id: string;
      name: string;
      slug: string;
    };
  }>;
  researchSummary: PublicStaffResearchSummaryDto;
  publicationDerivedResearchAreas?: Array<{
    id: string;
    name: string;
    slug: string;
    verifiedPublicationCount: number;
  }>;
  initialPublications: {
    items: PublicPublicationRow[];
    total: number;
  };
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

  // Phase 11 — Public Academic Staff Directory & Profiles
  searchPublicStaffDirectory(params: PublicStaffDirectoryParams): Promise<{
    items: PublicAcademicStaffRow[];
    total: number;
    totalPublicStaff: number;
  }>;
  // Phase 15 — Intelligent Academic Staff Search helpers (optional on test stubs)
  checkPublicStaffSearchPreconditions?(params: {
    facultyId?: string;
    departmentId?: string;
  }): Promise<{ totalPublicStaff: number; orgCompatible: boolean }>;
  searchConventionalStaffCandidates?(
    params: PublicStaffDirectoryParams,
    candidateLimit: number
  ): Promise<{
    candidates: Array<{
      staffId: string;
      rank: number;
      score: number;
      isExactName: boolean;
      firstName: string;
      lastName: string;
    }>;
    totalExactMatches: number;
    truncated: boolean;
  }>;
  hydratePublicStaffForSearch?(
    staffIds: readonly string[]
  ): Promise<PublicStaffSearchHydrationRow[]>;
  getPublicStaffFilterOptions(): Promise<PublicStaffFilterOptionsDto>;
  findPublicStaffProfileById(
    staffId: string,
    initialPublicationLimit: number
  ): Promise<PublicStaffProfileRow | null>;
  listPublicStaffPublications(
    staffId: string,
    page: number,
    limit: number
  ): Promise<{ items: PublicPublicationRow[]; total: number } | null>;

  // Phase 12 — Public Research Publication Directory & Details
  searchPublicPublicationsDirectory(params: PublicPublicationDirectoryParams): Promise<{
    items: PublicPublicationRow[];
    total: number;
    totalVerifiedPublications: number;
    activeAuthor: PublicPublicationActiveAuthorDto | null;
  }>;
  getPublicPublicationFilterOptions(): Promise<PublicPublicationFilterOptionsDto>;
  findPublicPublicationById(publicationId: string): Promise<PublicPublicationDetailRow | null>;
  findRelatedPublicPublications(publicationId: string): Promise<PublicPublicationRow[] | null>;
}
