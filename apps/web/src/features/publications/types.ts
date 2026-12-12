import type { PublicationStatus, PublicationType } from "./constants";

export type ReviewDecision = "VERIFIED" | "REJECTED";
export type PublicationRelationshipFilter = "all" | "submitted" | "coauthored";

export interface PublicationAuthorItem {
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

export interface PublicationReviewItem {
  id: string;
  submissionRevision: number;
  decision: ReviewDecision;
  notes: string | null;
  reason: string | null;
  reviewedAt: string;
  reviewerDisplayName: string;
}

export interface PublicationSubmitterSummary {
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

export interface StaffPublicationEligibility {
  isSubmitter: boolean;
  isCoAuthor: boolean;
  canEdit: boolean;
  canSubmit: boolean;
  canResubmit: boolean;
  canDeleteDraft: boolean;
}

export interface StaffPublicationListItem {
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
  eligibility: StaffPublicationEligibility;
}

export interface StaffPublicationDetail extends StaffPublicationListItem {
  abstract: string | null;
  doiUrl: string | null;
  publicationUrl: string | null;
  keywords: string[];
  authors: PublicationAuthorItem[];
  submittedBy: PublicationSubmitterSummary;
  reviews: PublicationReviewItem[];
}

export interface StaffPublicationSummary {
  totalAuthorized: number;
  submittedByMe: number;
  coAuthored: number;
  drafts: number;
  pendingReview: number;
  verified: number;
  rejected: number;
}

export interface PotentialDuplicateItem {
  matchKind: "DOI" | "TITLE_YEAR";
  publicationId: string | null;
  title: string | null;
  publicationYear: number | null;
  venue: string | null;
  status: PublicationStatus | null;
  message: string;
}

export interface DuplicateCheckResult {
  hasDoiConflict: boolean;
  potentialDuplicates: PotentialDuplicateItem[];
}

export interface AdminPublicationListItem {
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
  submittedBy: PublicationSubmitterSummary;
}

export interface AdminPublicationDetail extends AdminPublicationListItem {
  abstract: string | null;
  doiUrl: string | null;
  publicationUrl: string | null;
  keywords: string[];
  authors: PublicationAuthorItem[];
  reviews: PublicationReviewItem[];
  potentialDuplicates: PotentialDuplicateItem[];
  reviewEligibility: {
    canReview: boolean;
    expectedRevision: number;
  };
}

export interface AdminPublicationSummary {
  totalSubmitted: number;
  pendingReview: number;
  verified: number;
  rejected: number;
}

export interface InternalAuthorOption {
  academicStaffId: string;
  displayName: string;
  academicRank: string;
  departmentName: string;
  departmentCode: string;
}

export type PublicationAuthorDraft =
  | {
      localId: string;
      kind: "INTERNAL";
      academicStaffId: string;
      displayName: string;
      departmentName?: string | null;
      academicRank?: string | null;
      isCorresponding: boolean;
    }
  | {
      localId: string;
      kind: "EXTERNAL";
      displayName: string;
      affiliation: string | null;
      isCorresponding: boolean;
    };

export type PublicationAuthorPayload =
  | {
      kind: "INTERNAL";
      academicStaffId: string;
      isCorresponding: boolean;
    }
  | {
      kind: "EXTERNAL";
      displayName: string;
      affiliation: string | null;
      isCorresponding: boolean;
    };

export interface PublicationMutationPayload {
  title: string;
  publicationType: PublicationType;
  abstract: string | null;
  publicationYear: number | null;
  venue: string | null;
  doi: string | null;
  publicationUrl: string | null;
  keywords: string[];
  authors: PublicationAuthorPayload[];
}

export interface StaffPublicationListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | PublicationStatus;
  publicationType?: "" | PublicationType;
  publicationYear?: number;
  relationship?: PublicationRelationshipFilter;
  sortBy?: "updatedAt" | "createdAt" | "title" | "year" | "status";
  sortOrder?: "asc" | "desc";
}

export interface AdminPublicationListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | "PENDING" | "VERIFIED" | "REJECTED";
  publicationType?: "" | PublicationType;
  publicationYear?: number;
  facultyId?: string;
  departmentId?: string;
  sortBy?: "submittedAt" | "createdAt" | "title" | "year" | "status";
  sortOrder?: "asc" | "desc";
}
