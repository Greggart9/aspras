import {
  Prisma,
  PublicationStatus,
  ReviewDecision,
  Role,
  UserStatus,
  type PrismaClient
} from "@prisma/client";
import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import { buildStaffDisplayName } from "../staff/staff.types";
import { normalizeTitleForDuplicateMatch, PUBLICATION_LIMITS } from "./publication.constants";
import type {
  AdminPublicationListParams,
  AdminPublicationSummaryDto,
  CreatePublicationData,
  DuplicateCandidateQuery,
  DuplicateCandidateRecord,
  InternalAuthorOptionDto,
  PublicationAuthorInput,
  PublicationPersistenceRecord,
  PublicationRepository,
  StaffPublicationListParams,
  StaffPublicationSummaryDto,
  UpdatePublicationData
} from "./publication.types";

const publicationDetailSelect = Prisma.validator<Prisma.PublicationSelect>()({
  id: true,
  title: true,
  abstract: true,
  type: true,
  year: true,
  venue: true,
  doi: true,
  url: true,
  keywords: true,
  status: true,
  submissionRevision: true,
  submittedAt: true,
  verifiedAt: true,
  submittedById: true,
  createdAt: true,
  updatedAt: true,
  submittedBy: {
    select: {
      id: true,
      academicTitle: true,
      firstName: true,
      middleName: true,
      lastName: true,
      academicRank: true,
      department: {
        select: {
          id: true,
          name: true,
          code: true,
          faculty: {
            select: {
              id: true,
              name: true,
              code: true
            }
          }
        }
      }
    }
  },
  authors: {
    select: {
      id: true,
      staffId: true,
      name: true,
      affiliation: true,
      position: true,
      isCorresponding: true,
      staff: {
        select: {
          id: true,
          academicTitle: true,
          firstName: true,
          middleName: true,
          lastName: true,
          academicRank: true,
          department: {
            select: {
              name: true
            }
          }
        }
      }
    },
    orderBy: { position: "asc" }
  },
  reviews: {
    select: {
      id: true,
      submissionRevision: true,
      decision: true,
      notes: true,
      reason: true,
      reviewedAt: true,
      reviewer: {
        select: {
          id: true,
          role: true,
          staff: {
            select: {
              academicTitle: true,
              firstName: true,
              lastName: true
            }
          }
        }
      }
    },
    orderBy: [{ reviewedAt: "desc" }, { submissionRevision: "desc" }]
  }
});

type PublicationRow = Prisma.PublicationGetPayload<{ select: typeof publicationDetailSelect }>;

function toPersistenceRecord(row: PublicationRow): PublicationPersistenceRecord {
  return row;
}

function mapPublicationPrismaError(error: unknown): never {
  if (error instanceof AppError) throw error;

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const target = Array.isArray(error.meta?.target)
        ? error.meta.target.join(",").toLowerCase()
        : String(error.meta?.target ?? error.message).toLowerCase();

      if (target.includes("doi")) {
        throw new AppError(
          409,
          "PUBLICATION_DOI_EXISTS",
          "A publication with this DOI already exists in the system."
        );
      }
      if (target.includes("submission_revision") || target.includes("publication_reviews")) {
        throw new AppError(
          409,
          "PUBLICATION_ALREADY_REVIEWED",
          "This submission revision has already been reviewed. Refresh the record before continuing."
        );
      }
      if (target.includes("publication_authors")) {
        throw new AppError(
          400,
          "INVALID_PUBLICATION_AUTHOR",
          "Author ordering or internal author selection contains a duplicate entry."
        );
      }
      throw new AppError(409, "CONFLICT", "A conflicting publication record already exists.");
    }

    if (error.code === "P2034") {
      throw new AppError(
        409,
        "PUBLICATION_REVISION_CONFLICT",
        "This publication has changed since you opened it. Refresh the record before continuing."
      );
    }
  }

  throw error;
}

async function resolveAuthorCreates(
  tx: Prisma.TransactionClient,
  authors: readonly PublicationAuthorInput[]
): Promise<
  Array<{
    staffId: string | null;
    name: string;
    affiliation: string | null;
    position: number;
    isCorresponding: boolean;
  }>
> {
  const internalIds = authors
    .filter((a): a is Extract<PublicationAuthorInput, { kind: "INTERNAL" }> => a.kind === "INTERNAL")
    .map((a) => a.academicStaffId);

  const staffById = new Map<
    string,
    { id: string; academicTitle: string | null; firstName: string; middleName: string | null; lastName: string }
  >();

  if (internalIds.length > 0) {
    const foundStaff = await tx.academicStaff.findMany({
      where: {
        id: { in: internalIds },
        user: { role: Role.STAFF }
      },
      select: {
        id: true,
        academicTitle: true,
        firstName: true,
        middleName: true,
        lastName: true
      }
    });

    for (const s of foundStaff) {
      staffById.set(s.id, s);
    }

    if (staffById.size !== new Set(internalIds).size) {
      throw new AppError(
        400,
        "INVALID_PUBLICATION_AUTHOR",
        "One or more selected internal academic staff authors do not exist."
      );
    }
  }

  return authors.map((author, index) => {
    const position = index + 1;
    if (author.kind === "INTERNAL") {
      const staff = staffById.get(author.academicStaffId)!;
      return {
        staffId: staff.id,
        name: buildStaffDisplayName(staff),
        affiliation: null,
        position,
        isCorresponding: Boolean(author.isCorresponding)
      };
    }

    return {
      staffId: null,
      name: author.displayName,
      affiliation: author.affiliation ?? null,
      position,
      isCorresponding: Boolean(author.isCorresponding)
    };
  });
}

export function validatePersistedPublicationForSubmission(
  record: {
    title: string;
    abstract: string | null;
    year: number | null;
    venue: string | null;
    submittedById: string;
    authors: ReadonlyArray<{ staffId: string | null }>;
  },
  now: Date
): void {
  const errors: Array<{ field: string; message: string; code: string }> = [];
  const currentYear = now.getUTCFullYear();

  if (
    !record.title ||
    record.title.trim().length < PUBLICATION_LIMITS.titleMin ||
    record.title.trim().length > PUBLICATION_LIMITS.titleMax
  ) {
    errors.push({
      field: "title",
      message: `Publication title must be between ${PUBLICATION_LIMITS.titleMin} and ${PUBLICATION_LIMITS.titleMax} characters.`,
      code: "invalid_title"
    });
  }

  if (
    !record.abstract ||
    record.abstract.trim().length < PUBLICATION_LIMITS.abstractSubmitMin ||
    record.abstract.trim().length > PUBLICATION_LIMITS.abstractMax
  ) {
    errors.push({
      field: "abstract",
      message: `An abstract of at least ${PUBLICATION_LIMITS.abstractSubmitMin} characters is required before submission.`,
      code: "invalid_abstract"
    });
  }

  if (
    record.year === null ||
    !Number.isInteger(record.year) ||
    record.year < PUBLICATION_LIMITS.minYear ||
    record.year > currentYear
  ) {
    errors.push({
      field: "publicationYear",
      message: `Publication year must be a valid integer between ${PUBLICATION_LIMITS.minYear} and ${currentYear}.`,
      code: "invalid_year"
    });
  }

  if (
    !record.venue ||
    record.venue.trim().length < 2 ||
    record.venue.trim().length > PUBLICATION_LIMITS.venueMax
  ) {
    errors.push({
      field: "venue",
      message: "Publication venue (journal, conference, or publisher) is required before submission.",
      code: "invalid_venue"
    });
  }

  if (record.authors.length === 0) {
    errors.push({
      field: "authors",
      message: "At least one author is required before submission.",
      code: "invalid_authors"
    });
  }

  if (errors.length > 0) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Complete all required publication details before submitting for verification.",
      errors
    );
  }

  const includesSubmitter = record.authors.some((a) => a.staffId === record.submittedById);
  if (!includesSubmitter) {
    throw new AppError(
      400,
      "SUBMITTER_AUTHOR_REQUIRED",
      "You must be included in the author list to submit this publication.",
      [
        {
          field: "authors",
          message: "Submitting academic staff member must be listed as an internal author.",
          code: "submitter_author_required"
        }
      ]
    );
  }
}

function buildStaffOrderBy(
  sortBy: StaffPublicationListParams["sortBy"],
  sortOrder: StaffPublicationListParams["sortOrder"]
): Prisma.PublicationOrderByWithRelationInput[] {
  switch (sortBy) {
    case "title":
      return [{ title: sortOrder }, { id: "asc" }];
    case "year":
      return [{ year: sortOrder }, { updatedAt: "desc" }, { id: "asc" }];
    case "status":
      return [{ status: sortOrder }, { updatedAt: "desc" }, { id: "asc" }];
    case "createdAt":
      return [{ createdAt: sortOrder }, { id: "asc" }];
    case "updatedAt":
    default:
      return [{ updatedAt: sortOrder }, { id: "asc" }];
  }
}

function buildAdminOrderBy(
  sortBy: AdminPublicationListParams["sortBy"],
  sortOrder: AdminPublicationListParams["sortOrder"]
): Prisma.PublicationOrderByWithRelationInput[] {
  switch (sortBy) {
    case "title":
      return [{ title: sortOrder }, { id: "asc" }];
    case "year":
      return [{ year: sortOrder }, { submittedAt: "asc" }, { id: "asc" }];
    case "status":
      return [{ status: sortOrder }, { submittedAt: "asc" }, { id: "asc" }];
    case "createdAt":
      return [{ createdAt: sortOrder }, { id: "asc" }];
    case "submittedAt":
    default:
      // Deterministic oldest-pending-first review queue ordering
      return [{ submittedAt: sortOrder }, { createdAt: sortOrder }, { id: "asc" }];
  }
}

export function createPrismaPublicationRepository(prisma: PrismaClient): PublicationRepository {
  return {
    async resolveStaffIdForUser(userId: string) {
      const staff = await prisma.academicStaff.findUnique({
        where: { userId },
        select: { id: true }
      });
      return staff?.id ?? null;
    },

    async getStaffSummary(staffId: string): Promise<StaffPublicationSummaryDto> {
      const authorizedWhere: Prisma.PublicationWhereInput = {
        OR: [
          { submittedById: staffId },
          {
            status: { not: PublicationStatus.DRAFT },
            authors: { some: { staffId } }
          }
        ]
      };

      const [
        totalAuthorized,
        submittedByMe,
        coAuthored,
        drafts,
        pendingReview,
        verified,
        rejected
      ] = await Promise.all([
        prisma.publication.count({ where: authorizedWhere }),
        prisma.publication.count({ where: { submittedById: staffId } }),
        prisma.publication.count({
          where: {
            submittedById: { not: staffId },
            status: { not: PublicationStatus.DRAFT },
            authors: { some: { staffId } }
          }
        }),
        prisma.publication.count({
          where: { submittedById: staffId, status: PublicationStatus.DRAFT }
        }),
        prisma.publication.count({
          where: { ...authorizedWhere, status: PublicationStatus.PENDING }
        }),
        prisma.publication.count({
          where: { ...authorizedWhere, status: PublicationStatus.VERIFIED }
        }),
        prisma.publication.count({
          where: { submittedById: staffId, status: PublicationStatus.REJECTED }
        })
      ]);

      return {
        totalAuthorized,
        submittedByMe,
        coAuthored,
        drafts,
        pendingReview,
        verified,
        rejected
      };
    },

    async listStaffPublications(staffId: string, params: StaffPublicationListParams) {
      const ownershipWhere: Prisma.PublicationWhereInput =
        params.relationship === "submitted"
          ? { submittedById: staffId }
          : params.relationship === "coauthored"
            ? {
                submittedById: { not: staffId },
                status: { not: PublicationStatus.DRAFT },
                authors: { some: { staffId } }
              }
            : {
                OR: [
                  { submittedById: staffId },
                  {
                    status: { not: PublicationStatus.DRAFT },
                    authors: { some: { staffId } }
                  }
                ]
              };

      const searchClause: Prisma.PublicationWhereInput = params.search
        ? {
            OR: [
              { title: { contains: params.search, mode: "insensitive" } },
              { venue: { contains: params.search, mode: "insensitive" } },
              { doi: { contains: params.search, mode: "insensitive" } },
              { keywords: { has: params.search } }
            ]
          }
        : {};

      const where: Prisma.PublicationWhereInput = {
        AND: [
          ownershipWhere,
          ...(params.status !== "all" ? [{ status: params.status }] : []),
          ...(params.publicationType ? [{ type: params.publicationType }] : []),
          ...(params.publicationYear !== undefined ? [{ year: params.publicationYear }] : []),
          ...(params.search ? [searchClause] : [])
        ]
      };

      const { skip, take } = calculatePagination(params.page, params.limit, 0);
      const orderBy = buildStaffOrderBy(params.sortBy, params.sortOrder);

      const [total, rows] = await Promise.all([
        prisma.publication.count({ where }),
        prisma.publication.findMany({
          where,
          orderBy,
          skip,
          take,
          select: publicationDetailSelect
        })
      ]);

      return {
        items: rows.map(toPersistenceRecord),
        total
      };
    },

    async findPublicationById(id: string) {
      const row = await prisma.publication.findUnique({
        where: { id },
        select: publicationDetailSelect
      });
      return row ? toPersistenceRecord(row) : null;
    },

    async createDraft(staffId: string, data: CreatePublicationData) {
      try {
        const created = await prisma.$transaction(async (tx) => {
          const authorRows = await resolveAuthorCreates(tx, data.authors);

          return tx.publication.create({
            data: {
              title: data.title,
              abstract: data.abstract,
              type: data.publicationType,
              year: data.publicationYear,
              venue: data.venue,
              doi: data.doi,
              url: data.publicationUrl,
              keywords: data.keywords,
              status: PublicationStatus.DRAFT,
              submissionRevision: 0,
              submittedAt: null,
              verifiedAt: null,
              submittedById: staffId,
              authors: {
                create: authorRows
              }
            },
            select: publicationDetailSelect
          });
        });

        return toPersistenceRecord(created);
      } catch (error) {
        mapPublicationPrismaError(error);
      }
    },

    async updatePublication(staffId: string, publicationId: string, data: UpdatePublicationData) {
      try {
        const updated = await prisma.$transaction(async (tx) => {
          const locked = await tx.$queryRaw<
            Array<{ id: string; submitted_by_id: string; status: PublicationStatus }>
          >`
            SELECT "id", "submitted_by_id", "status"
            FROM "publications"
            WHERE "id" = ${publicationId}
            FOR UPDATE
          `;

          const current = locked[0];
          if (!current) {
            throw new AppError(404, "PUBLICATION_NOT_FOUND", "Publication could not be found.");
          }

          if (current.submitted_by_id !== staffId) {
            throw new AppError(
              403,
              "PUBLICATION_ACCESS_DENIED",
              "Only the submitting academic staff member can edit this publication."
            );
          }

          if (
            current.status !== PublicationStatus.DRAFT &&
            current.status !== PublicationStatus.REJECTED
          ) {
            throw new AppError(
              409,
              "PUBLICATION_NOT_EDITABLE",
              current.status === PublicationStatus.VERIFIED
                ? "Verified publications are read-only and cannot be edited directly."
                : "Pending publications cannot be edited while awaiting administrative review."
            );
          }

          if (data.authors !== undefined) {
            const authorRows = await resolveAuthorCreates(tx, data.authors);
            await tx.publicationAuthor.deleteMany({ where: { publicationId } });
            if (authorRows.length > 0) {
              await tx.publicationAuthor.createMany({
                data: authorRows.map((a) => ({
                  publicationId,
                  staffId: a.staffId,
                  name: a.name,
                  affiliation: a.affiliation,
                  position: a.position,
                  isCorresponding: a.isCorresponding
                }))
              });
            }
          }

          return tx.publication.update({
            where: { id: publicationId },
            data: {
              ...(data.title !== undefined ? { title: data.title } : {}),
              ...(data.abstract !== undefined ? { abstract: data.abstract } : {}),
              ...(data.publicationType !== undefined ? { type: data.publicationType } : {}),
              ...(data.publicationYear !== undefined ? { year: data.publicationYear } : {}),
              ...(data.venue !== undefined ? { venue: data.venue } : {}),
              ...(data.doi !== undefined ? { doi: data.doi } : {}),
              ...(data.publicationUrl !== undefined ? { url: data.publicationUrl } : {}),
              ...(data.keywords !== undefined ? { keywords: data.keywords } : {})
            },
            select: publicationDetailSelect
          });
        });

        return toPersistenceRecord(updated);
      } catch (error) {
        mapPublicationPrismaError(error);
      }
    },

    async deleteDraft(staffId: string, publicationId: string) {
      await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{ id: string; submitted_by_id: string; status: PublicationStatus }>
        >`
          SELECT "id", "submitted_by_id", "status"
          FROM "publications"
          WHERE "id" = ${publicationId}
          FOR UPDATE
        `;

        const current = locked[0];
        if (!current) {
          throw new AppError(404, "PUBLICATION_NOT_FOUND", "Publication could not be found.");
        }

        if (current.submitted_by_id !== staffId) {
          throw new AppError(
            403,
            "PUBLICATION_ACCESS_DENIED",
            "Only the submitting academic staff member can delete this draft."
          );
        }

        if (current.status !== PublicationStatus.DRAFT) {
          throw new AppError(
            409,
            "PUBLICATION_NOT_DELETABLE",
            "Only unpublished draft publications can be deleted."
          );
        }

        await tx.publication.delete({ where: { id: publicationId } });
      });
    },

    async submitPublication(staffId: string, publicationId: string, now: Date) {
      try {
        const submitted = await prisma.$transaction(async (tx) => {
          const locked = await tx.$queryRaw<
            Array<{
              id: string;
              submitted_by_id: string;
              status: PublicationStatus;
              submission_revision: number;
            }>
          >`
            SELECT "id", "submitted_by_id", "status", "submission_revision"
            FROM "publications"
            WHERE "id" = ${publicationId}
            FOR UPDATE
          `;

          const current = locked[0];
          if (!current) {
            throw new AppError(404, "PUBLICATION_NOT_FOUND", "Publication could not be found.");
          }

          if (current.submitted_by_id !== staffId) {
            throw new AppError(
              403,
              "PUBLICATION_ACCESS_DENIED",
              "Only the submitting academic staff member can submit this publication."
            );
          }

          if (
            current.status !== PublicationStatus.DRAFT &&
            current.status !== PublicationStatus.REJECTED
          ) {
            throw new AppError(
              409,
              "PUBLICATION_NOT_SUBMITTABLE",
              current.status === PublicationStatus.PENDING
                ? "This publication is already pending administrative review."
                : "This publication has already been verified."
            );
          }

          const fullRecord = await tx.publication.findUniqueOrThrow({
            where: { id: publicationId },
            select: {
              title: true,
              abstract: true,
              year: true,
              venue: true,
              submittedById: true,
              authors: { select: { staffId: true } }
            }
          });

          validatePersistedPublicationForSubmission(fullRecord, now);

          return tx.publication.update({
            where: { id: publicationId },
            data: {
              status: PublicationStatus.PENDING,
              submissionRevision: current.submission_revision + 1,
              submittedAt: now
            },
            select: publicationDetailSelect
          });
        });

        return toPersistenceRecord(submitted);
      } catch (error) {
        mapPublicationPrismaError(error);
      }
    },

    async listInternalAuthorOptions(params: { search?: string; limit: number }) {
      const terms = params.search ? params.search.split(/\s+/).filter(Boolean) : [];
      const rows = await prisma.academicStaff.findMany({
        where: {
          user: {
            role: Role.STAFF,
            status: UserStatus.ACTIVE
          },
          ...(terms.length > 0
            ? {
                AND: terms.map((term) => ({
                  OR: [
                    { firstName: { contains: term, mode: "insensitive" } },
                    { middleName: { contains: term, mode: "insensitive" } },
                    { lastName: { contains: term, mode: "insensitive" } },
                    { department: { name: { contains: term, mode: "insensitive" } } }
                  ]
                }))
              }
            : {})
        },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        take: params.limit,
        select: {
          id: true,
          academicTitle: true,
          firstName: true,
          middleName: true,
          lastName: true,
          academicRank: true,
          department: {
            select: {
              name: true,
              code: true
            }
          }
        }
      });

      return rows.map<InternalAuthorOptionDto>((row) => ({
        academicStaffId: row.id,
        displayName: buildStaffDisplayName(row),
        academicRank: row.academicRank,
        departmentName: row.department.name,
        departmentCode: row.department.code
      }));
    },

    async findDuplicateCandidates(input: DuplicateCandidateQuery) {
      const matches: DuplicateCandidateRecord[] = [];
      if (input.doi) {
        const excluded = input.excludePublicationId
          ? Prisma.sql`AND "id" <> ${input.excludePublicationId}`
          : Prisma.empty;
        const [doiMatch] = await prisma.$queryRaw<DuplicateCandidateRecord[]>`
          SELECT "id", "title", "year", "venue", "doi", "status", "submitted_by_id" AS "submittedById"
          FROM "publications"
          WHERE LOWER("doi") = ${input.doi} ${excluded}
        `;
        if (doiMatch) matches.push(doiMatch);
      }

      if (input.normalizedTitle.length < 5 || input.publicationYear === null) {
        return matches;
      }

      const visible: Prisma.PublicationWhereInput = input.viewerRole === "ADMIN"
        ? { status: { not: PublicationStatus.DRAFT } }
        : { OR: [
            { status: PublicationStatus.VERIFIED },
            ...(input.viewerStaffId ? [{ submittedById: input.viewerStaffId }] : [])
          ] };
      const excludedIds = matches.map((match) => match.id);
      if (input.excludePublicationId) excludedIds.push(input.excludePublicationId);

      // Use the same Unicode normalization for stored titles and the query. Scan
      // in bounded batches and apply the result limit only to exact matches.
      const batchSize = 100;
      const maxMatches = 100;
      let afterId: string | undefined;
      do {
        const rows: DuplicateCandidateRecord[] = await prisma.publication.findMany({
          where: {
            ...visible,
            year: input.publicationYear,
            id: { notIn: excludedIds, gt: afterId }
          },
          orderBy: { id: "asc" },
          take: batchSize,
          select: {
            id: true, title: true, year: true, venue: true, doi: true, status: true, submittedById: true
          }
        });
        for (const row of rows) {
          if (normalizeTitleForDuplicateMatch(row.title) === input.normalizedTitle) matches.push(row);
          if (matches.length === maxMatches) return matches;
        }
        afterId = rows.length === batchSize ? rows[rows.length - 1].id : undefined;
      } while (afterId !== undefined);

      return matches;
    },

    async getAdminSummary(): Promise<AdminPublicationSummaryDto> {
      const [pendingReview, verified, rejected] = await Promise.all([
        prisma.publication.count({ where: { status: PublicationStatus.PENDING } }),
        prisma.publication.count({ where: { status: PublicationStatus.VERIFIED } }),
        prisma.publication.count({ where: { status: PublicationStatus.REJECTED } })
      ]);

      return {
        totalSubmitted: pendingReview + verified + rejected,
        pendingReview,
        verified,
        rejected
      };
    },

    async listAdminPublications(params: AdminPublicationListParams) {
      const searchTerms = params.search ? params.search.split(/\s+/).filter(Boolean) : [];

      const where: Prisma.PublicationWhereInput = {
        AND: [
          // Exclude private drafts from all administrative queues
          { status: { not: PublicationStatus.DRAFT } },
          ...(params.status !== "all" ? [{ status: params.status }] : []),
          ...(params.publicationType ? [{ type: params.publicationType }] : []),
          ...(params.publicationYear !== undefined ? [{ year: params.publicationYear }] : []),
          // Department & faculty filters reflect the submitting academic staff member's organizational unit
          ...(params.departmentId ? [{ submittedBy: { departmentId: params.departmentId } }] : []),
          ...(params.facultyId
            ? [{ submittedBy: { department: { facultyId: params.facultyId } } }]
            : []),
          ...(searchTerms.length > 0
            ? searchTerms.map<Prisma.PublicationWhereInput>((term) => ({
                OR: [
                  { title: { contains: term, mode: "insensitive" } },
                  { venue: { contains: term, mode: "insensitive" } },
                  { doi: { contains: term, mode: "insensitive" } },
                  { submittedBy: { firstName: { contains: term, mode: "insensitive" } } },
                  { submittedBy: { lastName: { contains: term, mode: "insensitive" } } }
                ]
              }))
            : [])
        ]
      };

      const { skip, take } = calculatePagination(params.page, params.limit, 0);
      const orderBy = buildAdminOrderBy(params.sortBy, params.sortOrder);

      const [total, rows] = await Promise.all([
        prisma.publication.count({ where }),
        prisma.publication.findMany({
          where,
          orderBy,
          skip,
          take,
          select: publicationDetailSelect
        })
      ]);

      return {
        items: rows.map(toPersistenceRecord),
        total
      };
    },

    async reviewPublication(input) {
      try {
        const updated = await prisma.$transaction(async (tx) => {
          const locked = await tx.$queryRaw<
            Array<{
              id: string;
              status: PublicationStatus;
              submission_revision: number;
            }>
          >`
            SELECT "id", "status", "submission_revision"
            FROM "publications"
            WHERE "id" = ${input.publicationId}
            FOR UPDATE
          `;

          const current = locked[0];
          if (!current || current.status === PublicationStatus.DRAFT) {
            throw new AppError(404, "PUBLICATION_NOT_FOUND", "Submitted publication could not be found.");
          }

          if (current.status !== PublicationStatus.PENDING) {
            throw new AppError(
              409,
              "PUBLICATION_ALREADY_REVIEWED",
              "This publication has already been reviewed. Refresh the record to see the latest decision."
            );
          }

          if (current.submission_revision !== input.expectedRevision) {
            throw new AppError(
              409,
              "PUBLICATION_REVISION_CONFLICT",
              "This publication has changed since you opened it. Refresh the record before continuing."
            );
          }

          if (input.decision === ReviewDecision.REJECTED && (!input.reason || input.reason.trim().length < PUBLICATION_LIMITS.rejectionReasonMin)) {
            throw new AppError(
              400,
              "REJECTION_REASON_REQUIRED",
              `A rejection reason of at least ${PUBLICATION_LIMITS.rejectionReasonMin} characters is required.`
            );
          }

          await tx.publicationReview.create({
            data: {
              publicationId: input.publicationId,
              reviewerId: input.reviewerUserId,
              submissionRevision: current.submission_revision,
              decision: input.decision,
              notes: input.decision === ReviewDecision.VERIFIED ? input.notes : null,
              reason: input.decision === ReviewDecision.REJECTED ? input.reason : null,
              reviewedAt: input.now
            }
          });

          return tx.publication.update({
            where: { id: input.publicationId },
            data: {
              status:
                input.decision === ReviewDecision.VERIFIED
                  ? PublicationStatus.VERIFIED
                  : PublicationStatus.REJECTED,
              verifiedAt: input.decision === ReviewDecision.VERIFIED ? input.now : null
            },
            select: publicationDetailSelect
          });
        });

        return toPersistenceRecord(updated);
      } catch (error) {
        mapPublicationPrismaError(error);
      }
    }
  };
}
