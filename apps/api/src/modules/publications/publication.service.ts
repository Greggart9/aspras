import { PublicationStatus, ReviewDecision } from "@prisma/client";
import type { PaginationMeta } from "../../types/api";
import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import {
  NOOP_INTELLIGENCE_HOOKS,
  type IntelligenceHooks
} from "../intelligence/intelligence.orchestrator";
import { checkPublicationDuplicates } from "./publication-duplicates.service";
import {
  toAdminPublicationDetailDto,
  toAdminPublicationListItemDto,
  toStaffPublicationDetailDto,
  toStaffPublicationListItemDto
} from "./publication.mapper";
import {
  normalizeCreatePublicationInput,
  normalizeUpdatePublicationInput,
  type AdminPublicationListQuery,
  type AuthorLookupQuery,
  type CreatePublicationInput,
  type DuplicateCheckInput,
  type RejectPublicationInput,
  type StaffPublicationListQuery,
  type UpdatePublicationInput,
  type VerifyPublicationInput
} from "./publication.schema";
import type {
  AdminPublicationDetailDto,
  AdminPublicationListItemDto,
  AdminPublicationSummaryDto,
  DuplicateCheckResultDto,
  InternalAuthorOptionDto,
  PublicationRepository,
  StaffPublicationDetailDto,
  StaffPublicationListItemDto,
  StaffPublicationSummaryDto
} from "./publication.types";

export interface PublicationService {
  getStaffSummary(userId: string): Promise<StaffPublicationSummaryDto>;
  listStaffPublications(
    userId: string,
    query: StaffPublicationListQuery
  ): Promise<{ items: StaffPublicationListItemDto[]; meta: PaginationMeta }>;
  getStaffPublication(userId: string, publicationId: string): Promise<StaffPublicationDetailDto>;
  createDraft(userId: string, input: CreatePublicationInput): Promise<StaffPublicationDetailDto>;
  updatePublication(
    userId: string,
    publicationId: string,
    input: UpdatePublicationInput
  ): Promise<StaffPublicationDetailDto>;
  deleteDraft(userId: string, publicationId: string): Promise<void>;
  submitPublication(userId: string, publicationId: string): Promise<StaffPublicationDetailDto>;
  listInternalAuthorOptions(query: AuthorLookupQuery): Promise<InternalAuthorOptionDto[]>;
  checkStaffDuplicates(
    userId: string,
    input: DuplicateCheckInput
  ): Promise<DuplicateCheckResultDto>;

  getAdminSummary(): Promise<AdminPublicationSummaryDto>;
  listAdminPublications(
    query: AdminPublicationListQuery
  ): Promise<{ items: AdminPublicationListItemDto[]; meta: PaginationMeta }>;
  getAdminPublication(publicationId: string): Promise<AdminPublicationDetailDto>;
  verifyPublication(
    reviewerUserId: string,
    publicationId: string,
    input: VerifyPublicationInput
  ): Promise<AdminPublicationDetailDto>;
  rejectPublication(
    reviewerUserId: string,
    publicationId: string,
    input: RejectPublicationInput
  ): Promise<AdminPublicationDetailDto>;
}

export function createPublicationService(deps: {
  repo: PublicationRepository;
  clock?: () => Date;
  intelligenceHooks?: IntelligenceHooks;
}): PublicationService {
  const { repo } = deps;
  const clock = deps.clock ?? (() => new Date());
  const intelligence = deps.intelligenceHooks ?? NOOP_INTELLIGENCE_HOOKS;

  async function requireStaffId(userId: string): Promise<string> {
    const staffId = await repo.resolveStaffIdForUser(userId);
    if (!staffId) {
      throw new AppError(
        404,
        "STAFF_PROFILE_NOT_FOUND",
        "No academic staff profile is associated with this account."
      );
    }
    return staffId;
  }

  return {
    async getStaffSummary(userId: string) {
      const staffId = await requireStaffId(userId);
      return repo.getStaffSummary(staffId);
    },

    async listStaffPublications(userId: string, query: StaffPublicationListQuery) {
      const staffId = await requireStaffId(userId);
      const { items, total } = await repo.listStaffPublications(staffId, {
        page: query.page,
        limit: query.limit,
        search: query.search,
        status: query.status,
        publicationType: query.publicationType,
        publicationYear: query.publicationYear,
        relationship: query.relationship,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder
      });
      const { meta } = calculatePagination(query.page, query.limit, total);
      return {
        items: items.map((item) => toStaffPublicationListItemDto(item, staffId)),
        meta
      };
    },

    async getStaffPublication(userId: string, publicationId: string) {
      const staffId = await requireStaffId(userId);
      const record = await repo.findPublicationById(publicationId);
      if (!record) {
        throw new AppError(404, "PUBLICATION_NOT_FOUND", "Publication could not be found.");
      }

      const isSubmitter = record.submittedById === staffId;
      const isCoAuthor = record.authors.some((a) => a.staffId === staffId);

      // Private drafts are accessible strictly to their submitting owner (never co-authors)
      if (!isSubmitter && (!isCoAuthor || record.status === PublicationStatus.DRAFT)) {
        throw new AppError(404, "PUBLICATION_NOT_FOUND", "Publication could not be found.");
      }

      return toStaffPublicationDetailDto(record, staffId);
    },

    async createDraft(userId: string, input: CreatePublicationInput) {
      const staffId = await requireStaffId(userId);
      const normalized = normalizeCreatePublicationInput(input, staffId);
      const created = await repo.createDraft(staffId, normalized);
      return toStaffPublicationDetailDto(created, staffId);
    },

    async updatePublication(userId: string, publicationId: string, input: UpdatePublicationInput) {
      const staffId = await requireStaffId(userId);
      const normalized = normalizeUpdatePublicationInput(input);
      const updated = await repo.updatePublication(staffId, publicationId, normalized);
      return toStaffPublicationDetailDto(updated, staffId);
    },

    async deleteDraft(userId: string, publicationId: string) {
      const staffId = await requireStaffId(userId);
      await repo.deleteDraft(staffId, publicationId);
    },

    async submitPublication(userId: string, publicationId: string) {
      const staffId = await requireStaffId(userId);
      const submitted = await repo.submitPublication(staffId, publicationId, clock());
      return toStaffPublicationDetailDto(submitted, staffId);
    },

    async listInternalAuthorOptions(query: AuthorLookupQuery) {
      return repo.listInternalAuthorOptions({
        search: query.search,
        limit: query.limit
      });
    },

    async checkStaffDuplicates(userId: string, input: DuplicateCheckInput) {
      const staffId = await requireStaffId(userId);
      return checkPublicationDuplicates(repo, {
        title: input.title,
        publicationYear: input.publicationYear,
        doi: input.doi,
        excludePublicationId: input.excludePublicationId,
        viewerRole: "STAFF",
        viewerStaffId: staffId
      });
    },

    async getAdminSummary() {
      return repo.getAdminSummary();
    },

    async listAdminPublications(query: AdminPublicationListQuery) {
      const { items, total } = await repo.listAdminPublications({
        page: query.page,
        limit: query.limit,
        search: query.search,
        status: query.status,
        publicationType: query.publicationType,
        publicationYear: query.publicationYear,
        facultyId: query.facultyId,
        departmentId: query.departmentId,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder
      });
      const { meta } = calculatePagination(query.page, query.limit, total);
      return {
        items: items.map(toAdminPublicationListItemDto),
        meta
      };
    },

    async getAdminPublication(publicationId: string) {
      const record = await repo.findPublicationById(publicationId);
      if (!record || record.status === PublicationStatus.DRAFT) {
        throw new AppError(404, "PUBLICATION_NOT_FOUND", "Submitted publication could not be found.");
      }

      const duplicates = await checkPublicationDuplicates(repo, {
        title: record.title,
        publicationYear: record.year,
        doi: record.doi,
        excludePublicationId: record.id,
        viewerRole: "ADMIN"
      });

      return toAdminPublicationDetailDto(record, duplicates.potentialDuplicates);
    },

    async verifyPublication(
      reviewerUserId: string,
      publicationId: string,
      input: VerifyPublicationInput
    ) {
      const updated = await repo.reviewPublication({
        publicationId,
        reviewerUserId,
        decision: ReviewDecision.VERIFIED,
        expectedRevision: input.expectedRevision,
        notes: input.notes ?? null,
        reason: null,
        now: clock()
      });

      // Record durable publication embedding work AFTER the review transaction commits
      await intelligence.onPublicationVerified(updated.id).catch(() => undefined);

      const duplicates = await checkPublicationDuplicates(repo, {
        title: updated.title,
        publicationYear: updated.year,
        doi: updated.doi,
        excludePublicationId: updated.id,
        viewerRole: "ADMIN"
      });

      return toAdminPublicationDetailDto(updated, duplicates.potentialDuplicates);
    },

    async rejectPublication(
      reviewerUserId: string,
      publicationId: string,
      input: RejectPublicationInput
    ) {
      const updated = await repo.reviewPublication({
        publicationId,
        reviewerUserId,
        decision: ReviewDecision.REJECTED,
        expectedRevision: input.expectedRevision,
        notes: null,
        reason: input.reason,
        now: clock()
      });

      const duplicates = await checkPublicationDuplicates(repo, {
        title: updated.title,
        publicationYear: updated.year,
        doi: updated.doi,
        excludePublicationId: updated.id,
        viewerRole: "ADMIN"
      });

      return toAdminPublicationDetailDto(updated, duplicates.potentialDuplicates);
    }
  };
}
