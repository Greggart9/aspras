import type { PublicationStatus, PublicationType, ReviewDecision } from "@prisma/client";
import type { SortOrder } from "../faculties/faculty.types";

export type PublicationRelationshipFilter = "all" | "submitted" | "coauthored";
export type StaffPublicationSortField = "updatedAt" | "createdAt" | "title" | "year" | "status";
export type AdminPublicationSortField = "submittedAt" | "createdAt" | "title" | "year" | "status";

export interface PublicationAuthorDto {
  id: string;
  kind: "INTERNAL" | "EXTERNAL";
  academicStaffId: string | null;
  displayName: string;
  affiliation: string | null;
  departmentName: string | null;
  academicRank: string | null;
  position: number;
  isCorresponding: boolean;
}

export interface PublicationReviewDto {
  id: string;
  submissionRevision: number;
  decision: ReviewDecision;
  notes: string | null;
  reason: string | null;
  reviewedAt: string;
  reviewerDisplayName: string;
}

export interface PublicationSubmitterSummaryDto {
  id: string;
  displayName: string;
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
}

export interface StaffPublicationEligibilityDto {
  isSubmitter: boolean;
  isCoAuthor: boolean;
  canEdit: boolean;
  canSubmit: boolean;
  canResubmit: boolean;
  canDeleteDraft: boolean;
}

export interface StaffPublicationListItemDto {
  id: string;
  title: string;
  publicationType: PublicationType;
  publicationYear: number | null;
  venue: string | null;
  doi: string | null;
  status: PublicationStatus;
  submissionRevision: number;
  submittedAt: string | null;
  verifiedAt: string | null;
  updatedAt: string;
  createdAt: string;
  authorCount: number;
  latestRejectionReason: string | null;
  relationship: "SUBMITTER" | "CO_AUTHOR";
  eligibility: StaffPublicationEligibilityDto;
}

export interface StaffPublicationDetailDto extends StaffPublicationListItemDto {
  abstract: string | null;
  doiUrl: string | null;
  publicationUrl: string | null;
  keywords: string[];
  authors: PublicationAuthorDto[];
  submittedBy: PublicationSubmitterSummaryDto;
  reviews: PublicationReviewDto[];
}

export interface StaffPublicationSummaryDto {
  totalAuthorized: number;
  submittedByMe: number;
  coAuthored: number;
  drafts: number;
  pendingReview: number;
  verified: number;
  rejected: number;
}

export interface PotentialDuplicateDto {
  matchKind: "DOI" | "TITLE_YEAR";
  publicationId: string | null;
  title: string | null;
  publicationYear: number | null;
  venue: string | null;
  status: PublicationStatus | null;
  message: string;
}

export interface DuplicateCheckResultDto {
  hasDoiConflict: boolean;
  potentialDuplicates: PotentialDuplicateDto[];
}

export interface AdminPublicationListItemDto {
  id: string;
  title: string;
  publicationType: PublicationType;
  publicationYear: number | null;
  venue: string | null;
  doi: string | null;
  status: PublicationStatus;
  submissionRevision: number;
  submittedAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  authorCount: number;
  submittedBy: PublicationSubmitterSummaryDto;
}

export interface AdminPublicationDetailDto extends AdminPublicationListItemDto {
  abstract: string | null;
  doiUrl: string | null;
  publicationUrl: string | null;
  keywords: string[];
  authors: PublicationAuthorDto[];
  reviews: PublicationReviewDto[];
  potentialDuplicates: PotentialDuplicateDto[];
  reviewEligibility: {
    canReview: boolean;
    expectedRevision: number;
  };
}

export interface AdminPublicationSummaryDto {
  totalSubmitted: number;
  pendingReview: number;
  verified: number;
  rejected: number;
}

export interface InternalAuthorOptionDto {
  academicStaffId: string;
  displayName: string;
  academicRank: string;
  departmentName: string;
  departmentCode: string;
}

export type PublicationAuthorInput =
  | {
      kind: "INTERNAL";
      academicStaffId: string;
      isCorresponding?: boolean;
    }
  | {
      kind: "EXTERNAL";
      displayName: string;
      affiliation?: string | null;
      isCorresponding?: boolean;
    };

export interface CreatePublicationData {
  title: string;
  abstract: string | null;
  publicationType: PublicationType;
  publicationYear: number | null;
  venue: string | null;
  doi: string | null;
  publicationUrl: string | null;
  keywords: string[];
  authors: PublicationAuthorInput[];
}

export interface UpdatePublicationData {
  title?: string;
  abstract?: string | null;
  publicationType?: PublicationType;
  publicationYear?: number | null;
  venue?: string | null;
  doi?: string | null;
  publicationUrl?: string | null;
  keywords?: string[];
  authors?: PublicationAuthorInput[];
}

export interface StaffPublicationListParams {
  page: number;
  limit: number;
  search?: string;
  status: "all" | PublicationStatus;
  publicationType?: PublicationType;
  publicationYear?: number;
  relationship: PublicationRelationshipFilter;
  sortBy: StaffPublicationSortField;
  sortOrder: SortOrder;
}

export interface AdminPublicationListParams {
  page: number;
  limit: number;
  search?: string;
  status: "all" | "PENDING" | "VERIFIED" | "REJECTED";
  publicationType?: PublicationType;
  publicationYear?: number;
  facultyId?: string;
  departmentId?: string;
  sortBy: AdminPublicationSortField;
  sortOrder: SortOrder;
}

export interface PublicationPersistenceRecord {
  id: string;
  title: string;
  abstract: string | null;
  type: PublicationType;
  year: number | null;
  venue: string | null;
  doi: string | null;
  url: string | null;
  keywords: string[];
  status: PublicationStatus;
  submissionRevision: number;
  submittedAt: Date | null;
  verifiedAt: Date | null;
  submittedById: string;
  createdAt: Date;
  updatedAt: Date;
  submittedBy: {
    id: string;
    academicTitle: string | null;
    firstName: string;
    middleName: string | null;
    lastName: string;
    academicRank: string;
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
  };
  authors: Array<{
    id: string;
    staffId: string | null;
    name: string;
    affiliation: string | null;
    position: number;
    isCorresponding: boolean;
    staff: {
      id: string;
      academicTitle: string | null;
      firstName: string;
      middleName: string | null;
      lastName: string;
      academicRank: string;
      department: {
        name: string;
      };
    } | null;
  }>;
  reviews: Array<{
    id: string;
    submissionRevision: number;
    decision: ReviewDecision;
    notes: string | null;
    reason: string | null;
    reviewedAt: Date;
    reviewer: {
      id: string;
      role: string;
      staff: {
        academicTitle: string | null;
        firstName: string;
        lastName: string;
      } | null;
    };
  }>;
}

export interface DuplicateCandidateRecord {
  id: string;
  title: string;
  year: number | null;
  venue: string | null;
  doi: string | null;
  status: PublicationStatus;
  submittedById: string;
}

export interface DuplicateCandidateQuery {
  doi: string | null;
  normalizedTitle: string;
  publicationYear: number | null;
  excludePublicationId?: string;
  viewerRole: "STAFF" | "ADMIN";
  viewerStaffId?: string;
}

export interface PublicationRepository {
  resolveStaffIdForUser(userId: string): Promise<string | null>;

  getStaffSummary(staffId: string): Promise<StaffPublicationSummaryDto>;
  listStaffPublications(
    staffId: string,
    params: StaffPublicationListParams
  ): Promise<{ items: PublicationPersistenceRecord[]; total: number }>;
  findPublicationById(id: string): Promise<PublicationPersistenceRecord | null>;

  createDraft(staffId: string, data: CreatePublicationData): Promise<PublicationPersistenceRecord>;
  updatePublication(
    staffId: string,
    publicationId: string,
    data: UpdatePublicationData
  ): Promise<PublicationPersistenceRecord>;
  deleteDraft(staffId: string, publicationId: string): Promise<void>;
  submitPublication(
    staffId: string,
    publicationId: string,
    now: Date
  ): Promise<PublicationPersistenceRecord>;

  listInternalAuthorOptions(params: {
    search?: string;
    limit: number;
  }): Promise<InternalAuthorOptionDto[]>;

  findDuplicateCandidates(input: DuplicateCandidateQuery): Promise<DuplicateCandidateRecord[]>;

  getAdminSummary(): Promise<AdminPublicationSummaryDto>;
  listAdminPublications(
    params: AdminPublicationListParams
  ): Promise<{ items: PublicationPersistenceRecord[]; total: number }>;
  reviewPublication(input: {
    publicationId: string;
    reviewerUserId: string;
    decision: ReviewDecision;
    expectedRevision: number;
    notes: string | null;
    reason: string | null;
    now: Date;
  }): Promise<PublicationPersistenceRecord>;
}
