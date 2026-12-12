import type { PaginationMeta } from "../../types/api";
import type {
  PublicAcademicStaffCardDto,
  PublicAcademicStaffRow,
  PublicStaffFilterOptionsDto
} from "../public/public.types";
import type { CollaboratorCategory } from "./collaborators.schema";
import type {
  CollaboratorMatchEvidenceItem,
  CollaboratorRelationshipContext
} from "./recommendation-evidence.service";

export type CollaboratorAvailabilityStatus =
  | "AVAILABLE"
  | "LIMITED_EVIDENCE"
  | "REPRESENTATIONS_PENDING"
  | "CONVENTIONAL_FALLBACK"
  | "INSUFFICIENT_PROFILE_INFORMATION"
  | "NO_RELEVANT_CANDIDATES";

export type CollaboratorEffectiveMethod = "hybrid" | "conventional_fallback" | "none";

export interface CollaboratorRecommendationCardDto
  extends Omit<PublicAcademicStaffCardDto, "matchEvidence"> {
  relationship: CollaboratorRelationshipContext;
  matchEvidence: CollaboratorMatchEvidenceItem[];
}

export interface CollaboratorSubjectContextDto {
  isProfilePublic: boolean;
  departmentName: string;
  facultyName: string;
  specializations: string[];
  declaredResearchInterests: Array<{ id: string; name: string; slug: string }>;
  verifiedPublicationCount: number;
  hasProfileEmbedding: boolean;
  hasResearchEmbedding: boolean;
  representationsPending: boolean;
  profileImprovementSuggestions: string[];
}

export interface CollaboratorRecommendationMetadataDto {
  methodologyVersion: string;
  requestedMethod: "hybrid";
  effectiveMethod: CollaboratorEffectiveMethod;
  availability: CollaboratorAvailabilityStatus;
  degraded: boolean;
  candidatePoolTruncated: boolean;
  countType: "retrieved_candidates" | "exact_matches";
  activeCategory: CollaboratorCategory;
}

export interface CollaboratorRecommendationsResult {
  items: CollaboratorRecommendationCardDto[];
  meta: PaginationMeta & {
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
  subjectContext: CollaboratorSubjectContextDto;
  recommendation: CollaboratorRecommendationMetadataDto;
}

export interface CollaboratorSubjectRecord {
  id: string;
  userId: string;
  departmentId: string;
  departmentName: string;
  facultyId: string;
  facultyName: string;
  isProfilePublic: boolean;
  biography: string | null;
  specializations: string[];
  teachingInterests: string[];
  qualificationCount: number;
  courseCount: number;
  experienceCount: number;
  declaredInterests: Array<{ id: string; name: string; slug: string }>;
  confirmedResearchAreas: Array<{ id: string; name: string; slug: string }>;
  verifiedPublicationCount: number;
}

export interface CollaboratorCandidateHydrationRow extends PublicAcademicStaffRow {
  teachingInterests: string[];
  confirmedResearchAreas: Array<{ id: string; name: string; slug: string }>;
}

export interface CollaboratorStructuredFilterParams {
  excludeStaffId: string;
  excludeDepartmentId?: string;
  excludeFacultyId?: string;
  excludeStaffIds?: readonly string[];
  onlyStaffIds?: readonly string[];
  facultyId?: string;
  departmentId?: string;
  rank?: string;
  specialization?: string;
  researchArea?: string;
  publicationResearchAreaId?: string;
}

export interface CollaboratorRepository {
  findSubjectByUserId(userId: string): Promise<CollaboratorSubjectRecord | null>;
  areOrgFiltersCompatible(facultyId?: string, departmentId?: string): Promise<boolean>;
  getVerifiedCoAuthorCounts(subjectStaffId: string): Promise<Map<string, number>>;
  findStructuredOverlapCandidateIds(params: {
    subjectDeclaredInterestIds: readonly string[];
    subjectConfirmedAreaIds: readonly string[];
    subjectSpecializations: readonly string[];
    filters: CollaboratorStructuredFilterParams;
    candidateLimit: number;
  }): Promise<{ staffIds: string[]; truncated: boolean }>;
  hydrateEligibleCandidates(
    staffIds: readonly string[]
  ): Promise<CollaboratorCandidateHydrationRow[]>;
  getFilterOptions(): Promise<PublicStaffFilterOptionsDto>;
}
