import type { PublicAcademicStaffCardData } from "@/features/home/types";
import type { PublicStaffFilterOptions } from "@/features/staff/public-types";

export type CollaboratorCategory =
  | "all"
  | "new"
  | "previous_coauthors"
  | "cross_department"
  | "cross_faculty";

export type CollaboratorAvailabilityStatus =
  | "AVAILABLE"
  | "LIMITED_EVIDENCE"
  | "REPRESENTATIONS_PENDING"
  | "CONVENTIONAL_FALLBACK"
  | "INSUFFICIENT_PROFILE_INFORMATION"
  | "NO_RELEVANT_CANDIDATES";

export type CollaboratorEffectiveMethod = "hybrid" | "conventional_fallback" | "none";

export type CollaboratorMatchEvidenceType =
  | "SHARED_DECLARED_INTEREST"
  | "SHARED_CONFIRMED_RESEARCH_AREA"
  | "RELATED_SPECIALIZATION"
  | "RELATED_TEACHING"
  | "RELATED_ACADEMIC_PROFILE"
  | "RELATED_RESEARCH_EXPERTISE"
  | "PREVIOUS_COAUTHORSHIP";

export interface CollaboratorMatchEvidenceItem {
  type: CollaboratorMatchEvidenceType;
  label: string;
  detail: string;
  values?: string[];
}

export interface CollaboratorRelationshipContext {
  sameDepartment: boolean;
  sameFaculty: boolean;
  sharedVerifiedPublicationCount: number;
}

export interface CollaboratorRecommendationCardData
  extends Omit<PublicAcademicStaffCardData, "matchEvidence"> {
  relationship: CollaboratorRelationshipContext;
  matchEvidence: CollaboratorMatchEvidenceItem[];
}

export interface CollaboratorSubjectContext {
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

export interface CollaboratorRecommendationMetadata {
  methodologyVersion: string;
  requestedMethod: "hybrid";
  effectiveMethod: CollaboratorEffectiveMethod;
  availability: CollaboratorAvailabilityStatus;
  degraded: boolean;
  candidatePoolTruncated: boolean;
  countType: "retrieved_candidates" | "exact_matches";
  activeCategory: CollaboratorCategory;
}

export interface CollaboratorRecommendationsParams {
  category?: CollaboratorCategory;
  facultyId?: string;
  departmentId?: string;
  rank?: string;
  specialization?: string;
  researchArea?: string;
  publicationResearchAreaId?: string;
  page?: number;
  limit?: number;
}

export interface CollaboratorRecommendationsResponse {
  items: CollaboratorRecommendationCardData[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
  subjectContext: CollaboratorSubjectContext;
  recommendation: CollaboratorRecommendationMetadata;
}

export type CollaboratorFilterOptions = PublicStaffFilterOptions;
