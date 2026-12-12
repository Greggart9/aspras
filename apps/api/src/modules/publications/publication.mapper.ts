import { PublicationStatus, ReviewDecision } from "@prisma/client";
import { buildStaffDisplayName } from "../staff/staff.types";
import { formatDoiUrl } from "./publication.constants";
import type {
  AdminPublicationDetailDto,
  AdminPublicationListItemDto,
  PotentialDuplicateDto,
  PublicationAuthorDto,
  PublicationPersistenceRecord,
  PublicationReviewDto,
  PublicationSubmitterSummaryDto,
  StaffPublicationDetailDto,
  StaffPublicationEligibilityDto,
  StaffPublicationListItemDto
} from "./publication.types";

function mapSubmitter(record: PublicationPersistenceRecord["submittedBy"]): PublicationSubmitterSummaryDto {
  return {
    id: record.id,
    displayName: buildStaffDisplayName(record),
    academicRank: record.academicRank,
    department: {
      id: record.department.id,
      name: record.department.name,
      code: record.department.code
    },
    faculty: {
      id: record.department.faculty.id,
      name: record.department.faculty.name,
      code: record.department.faculty.code
    }
  };
}

function mapAuthors(authors: PublicationPersistenceRecord["authors"]): PublicationAuthorDto[] {
  return [...authors]
    .sort((a, b) => a.position - b.position)
    .map((author) => {
      const isInternal = author.staffId !== null;
      return {
        id: author.id,
        kind: isInternal ? "INTERNAL" : "EXTERNAL",
        academicStaffId: author.staffId,
        displayName: author.staff ? buildStaffDisplayName(author.staff) : author.name,
        affiliation: author.affiliation,
        departmentName: author.staff?.department.name ?? null,
        academicRank: author.staff?.academicRank ?? null,
        position: author.position,
        isCorresponding: author.isCorresponding
      };
    });
}

function mapReviews(
  reviews: PublicationPersistenceRecord["reviews"],
  options: { includeNotes: boolean }
): PublicationReviewDto[] {
  return [...reviews]
    .sort((a, b) => b.reviewedAt.getTime() - a.reviewedAt.getTime() || b.submissionRevision - a.submissionRevision)
    .map((review) => ({
      id: review.id,
      submissionRevision: review.submissionRevision,
      decision: review.decision,
      notes: options.includeNotes ? review.notes : null,
      reason: review.reason,
      reviewedAt: review.reviewedAt.toISOString(),
      reviewerDisplayName: review.reviewer.staff
        ? buildStaffDisplayName({
            academicTitle: review.reviewer.staff.academicTitle,
            firstName: review.reviewer.staff.firstName,
            middleName: null,
            lastName: review.reviewer.staff.lastName
          })
        : "University Administrator"
    }));
}

function extractLatestRejectionReason(
  record: PublicationPersistenceRecord,
  isSubmitter: boolean
): string | null {
  if (!isSubmitter || record.status !== PublicationStatus.REJECTED) {
    return null;
  }
  const latestRejection = [...record.reviews]
    .filter((r) => r.decision === ReviewDecision.REJECTED)
    .sort((a, b) => b.reviewedAt.getTime() - a.reviewedAt.getTime() || b.submissionRevision - a.submissionRevision)[0];
  return latestRejection?.reason ?? null;
}

export function computeStaffPublicationEligibility(
  record: PublicationPersistenceRecord,
  viewerStaffId: string
): StaffPublicationEligibilityDto {
  const isSubmitter = record.submittedById === viewerStaffId;
  const isCoAuthor = record.authors.some((a) => a.staffId === viewerStaffId);
  const canEdit =
    isSubmitter &&
    (record.status === PublicationStatus.DRAFT || record.status === PublicationStatus.REJECTED);
  const canSubmit = isSubmitter && record.status === PublicationStatus.DRAFT;
  const canResubmit = isSubmitter && record.status === PublicationStatus.REJECTED;
  const canDeleteDraft = isSubmitter && record.status === PublicationStatus.DRAFT;

  return {
    isSubmitter,
    isCoAuthor,
    canEdit,
    canSubmit,
    canResubmit,
    canDeleteDraft
  };
}

export function toStaffPublicationListItemDto(
  record: PublicationPersistenceRecord,
  viewerStaffId: string
): StaffPublicationListItemDto {
  const eligibility = computeStaffPublicationEligibility(record, viewerStaffId);
  return {
    id: record.id,
    title: record.title,
    publicationType: record.type,
    publicationYear: record.year,
    venue: record.venue,
    doi: record.doi,
    status: record.status,
    submissionRevision: record.submissionRevision,
    submittedAt: record.submittedAt ? record.submittedAt.toISOString() : null,
    verifiedAt: record.verifiedAt ? record.verifiedAt.toISOString() : null,
    updatedAt: record.updatedAt.toISOString(),
    createdAt: record.createdAt.toISOString(),
    authorCount: record.authors.length,
    latestRejectionReason: extractLatestRejectionReason(record, eligibility.isSubmitter),
    relationship: eligibility.isSubmitter ? "SUBMITTER" : "CO_AUTHOR",
    eligibility
  };
}

export function toStaffPublicationDetailDto(
  record: PublicationPersistenceRecord,
  viewerStaffId: string
): StaffPublicationDetailDto {
  const base = toStaffPublicationListItemDto(record, viewerStaffId);
  const isSubmitter = base.eligibility.isSubmitter;

  return {
    ...base,
    abstract: record.abstract,
    doiUrl: formatDoiUrl(record.doi),
    publicationUrl: record.url,
    keywords: record.keywords,
    authors: mapAuthors(record.authors),
    submittedBy: mapSubmitter(record.submittedBy),
    // Review history and rejection reasons are restricted to the submitting staff member
    reviews: isSubmitter ? mapReviews(record.reviews, { includeNotes: true }) : []
  };
}

export function toAdminPublicationListItemDto(
  record: PublicationPersistenceRecord
): AdminPublicationListItemDto {
  return {
    id: record.id,
    title: record.title,
    publicationType: record.type,
    publicationYear: record.year,
    venue: record.venue,
    doi: record.doi,
    status: record.status,
    submissionRevision: record.submissionRevision,
    submittedAt: record.submittedAt ? record.submittedAt.toISOString() : null,
    verifiedAt: record.verifiedAt ? record.verifiedAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    authorCount: record.authors.length,
    submittedBy: mapSubmitter(record.submittedBy)
  };
}

export function toAdminPublicationDetailDto(
  record: PublicationPersistenceRecord,
  potentialDuplicates: PotentialDuplicateDto[]
): AdminPublicationDetailDto {
  const base = toAdminPublicationListItemDto(record);
  return {
    ...base,
    abstract: record.abstract,
    doiUrl: formatDoiUrl(record.doi),
    publicationUrl: record.url,
    keywords: record.keywords,
    authors: mapAuthors(record.authors),
    reviews: mapReviews(record.reviews, { includeNotes: true }),
    potentialDuplicates,
    reviewEligibility: {
      canReview: record.status === PublicationStatus.PENDING,
      expectedRevision: record.submissionRevision
    }
  };
}
