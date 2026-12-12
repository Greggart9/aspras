import { PublicationStatus, PublicationType } from "@prisma/client";
import { z } from "zod";
import { AppError } from "../../utils/api-error";
import { createSortSchema, paginationQuerySchema } from "../../utils/pagination";
import {
  hasDisallowedTextControlChars,
  normalizePublicationKeywords,
  normalizeSingleLine,
  PUBLICATION_LIMITS,
  PUBLICATION_TYPES,
  validateAndNormalizeDoi,
  validateAndNormalizePublicationUrl
} from "./publication.constants";
import type {
  CreatePublicationData,
  PublicationAuthorInput,
  UpdatePublicationData
} from "./publication.types";

const FORBIDDEN_PUBLICATION_MUTATION_FIELDS = new Set([
  "status",
  "submittedById",
  "submittedBy",
  "submittedAt",
  "verifiedAt",
  "submissionRevision",
  "reviews",
  "reviewerId",
  "embedding",
  "researchAreas",
  "id"
]);

export function assertNoForbiddenPublicationFields(body: unknown): void {
  if (!body || typeof body !== "object" || Array.isArray(body)) return;
  const forbidden = Object.keys(body as Record<string, unknown>).filter((key) =>
    FORBIDDEN_PUBLICATION_MUTATION_FIELDS.has(key)
  );
  if (forbidden.length > 0) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Publication workflow status, ownership, and review metadata cannot be modified directly.",
      forbidden.map((field) => ({
        field: `body.${field}`,
        message: "This field is system-managed and cannot be supplied directly.",
        code: "invalid_field"
      }))
    );
  }
}

export const publicationIdParamSchema = z.object({
  id: z.string().guid("Invalid publication identifier.")
});

const internalAuthorSchema = z
  .object({
    kind: z.literal("INTERNAL"),
    academicStaffId: z.string().guid("Select a valid internal academic staff member."),
    isCorresponding: z.boolean().optional().default(false)
  })
  .strict();

const externalAuthorSchema = z
  .object({
    kind: z.literal("EXTERNAL"),
    displayName: z
      .string({ error: (issue) => issue.input === undefined ? "External author name is required." : undefined })
      .transform(normalizeSingleLine)
      .pipe(
        z
          .string()
          .min(2, "External author name must be at least 2 characters.")
          .max(
            PUBLICATION_LIMITS.authorNameMax,
            `External author name must be at most ${PUBLICATION_LIMITS.authorNameMax} characters.`
          )
      ),
    affiliation: z
      .string()
      .nullable()
      .optional()
      .transform((value) => {
        if (value === undefined || value === null) return null;
        const clean = normalizeSingleLine(value);
        return clean.length > 0 ? clean : null;
      })
      .refine(
        (value) => value === null || value.length <= PUBLICATION_LIMITS.authorAffiliationMax,
        `Affiliation must be at most ${PUBLICATION_LIMITS.authorAffiliationMax} characters.`
      ),
    isCorresponding: z.boolean().optional().default(false)
  })
  .strict();

const publicationAuthorInputSchema = z.discriminatedUnion("kind", [
  internalAuthorSchema,
  externalAuthorSchema
]);

const titleSchema = z
  .string({ error: (issue) => issue.input === undefined ? "Publication title is required." : undefined })
  .refine((value) => !hasDisallowedTextControlChars(value), "Title contains unsupported control characters.")
  .transform(normalizeSingleLine)
  .pipe(
    z
      .string()
      .min(
        PUBLICATION_LIMITS.titleMin,
        `Publication title must be at least ${PUBLICATION_LIMITS.titleMin} characters.`
      )
      .max(
        PUBLICATION_LIMITS.titleMax,
        `Publication title must be at most ${PUBLICATION_LIMITS.titleMax} characters.`
      )
  );

const publicationTypeSchema = z.enum(PUBLICATION_TYPES, {
  error: "Select a valid publication type."
});

const nullableAbstractSchema = z
  .string()
  .refine(
    (value) => !hasDisallowedTextControlChars(value),
    "Abstract contains unsupported control characters."
  )
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const normalized = value.replace(/\r\n?/g, "\n").trim();
    return normalized.length > 0 ? normalized : null;
  })
  .refine(
    (value) => value === undefined || value === null || value.length <= PUBLICATION_LIMITS.abstractMax,
    `Abstract must be at most ${PUBLICATION_LIMITS.abstractMax} characters.`
  );

const nullableYearSchema = z
  .number({ error: (issue) => issue.input === undefined ? undefined : "Publication year must be a whole number." })
  .int("Publication year must be a whole number.")
  .min(PUBLICATION_LIMITS.minYear, `Publication year must be ${PUBLICATION_LIMITS.minYear} or later.`)
  .refine(
    (year) => year <= new Date().getUTCFullYear(),
    "Publication year cannot be in the future."
  )
  .nullable()
  .optional();

const nullableVenueSchema = z
  .string()
  .refine((value) => !hasDisallowedTextControlChars(value), "Venue contains unsupported control characters.")
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const clean = normalizeSingleLine(value);
    return clean.length > 0 ? clean : null;
  })
  .refine(
    (value) => value === undefined || value === null || value.length <= PUBLICATION_LIMITS.venueMax,
    `Publication venue must be at most ${PUBLICATION_LIMITS.venueMax} characters.`
  );

const nullableStringSchema = z.string().nullable().optional();

const authorsArraySchema = z
  .array(publicationAuthorInputSchema)
  .max(
    PUBLICATION_LIMITS.maxAuthors,
    `A publication may list at most ${PUBLICATION_LIMITS.maxAuthors} authors.`
  );

export const createPublicationSchema = z
  .object({
    title: titleSchema,
    publicationType: publicationTypeSchema.default(PublicationType.JOURNAL_ARTICLE),
    abstract: nullableAbstractSchema,
    publicationYear: nullableYearSchema,
    venue: nullableVenueSchema,
    doi: nullableStringSchema,
    publicationUrl: nullableStringSchema,
    keywords: z.array(z.string()).optional().default([]),
    authors: authorsArraySchema.optional().default([])
  })
  .strict();

export const updatePublicationSchema = z
  .object({
    title: titleSchema.optional(),
    publicationType: publicationTypeSchema.optional(),
    abstract: nullableAbstractSchema,
    publicationYear: nullableYearSchema,
    venue: nullableVenueSchema,
    doi: nullableStringSchema,
    publicationUrl: nullableStringSchema,
    keywords: z.array(z.string()).optional(),
    authors: authorsArraySchema.optional()
  })
  .strict()
  .refine(
    (data) =>
      data.title !== undefined ||
      data.publicationType !== undefined ||
      data.abstract !== undefined ||
      data.publicationYear !== undefined ||
      data.venue !== undefined ||
      data.doi !== undefined ||
      data.publicationUrl !== undefined ||
      data.keywords !== undefined ||
      data.authors !== undefined,
    { message: "Provide at least one publication field to update." }
  );

function assertUniqueInternalAuthors(authors: readonly PublicationAuthorInput[]): void {
  const seenInternal = new Set<string>();
  for (const author of authors) {
    if (author.kind === "INTERNAL") {
      if (seenInternal.has(author.academicStaffId)) {
        throw new AppError(
          400,
          "INVALID_PUBLICATION_AUTHOR",
          "Each internal academic staff author may appear only once on a publication.",
          [
            {
              field: "body.authors",
              message: "Duplicate internal academic staff author selected.",
              code: "custom"
            }
          ]
        );
      }
      seenInternal.add(author.academicStaffId);
    }
  }
}

function parseOptionalDoi(raw: string | null | undefined): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw.trim() === "") return null;
  const checked = validateAndNormalizeDoi(raw);
  if (!checked.ok) {
    throw new AppError(400, "VALIDATION_ERROR", checked.message, [
      { field: "body.doi", message: checked.message, code: "custom" }
    ]);
  }
  return checked.value;
}

function parseOptionalUrl(raw: string | null | undefined): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw.trim() === "") return null;
  const checked = validateAndNormalizePublicationUrl(raw);
  if (!checked.ok) {
    throw new AppError(400, "VALIDATION_ERROR", checked.message, [
      { field: "body.publicationUrl", message: checked.message, code: "custom" }
    ]);
  }
  return checked.value;
}

function parseKeywords(raw: readonly string[] | undefined): string[] | undefined {
  if (raw === undefined) return undefined;
  const checked = normalizePublicationKeywords(raw);
  if (!checked.ok) {
    throw new AppError(400, "VALIDATION_ERROR", checked.message, [
      { field: "body.keywords", message: checked.message, code: "custom" }
    ]);
  }
  return checked.value;
}

export function normalizeCreatePublicationInput(
  input: z.infer<typeof createPublicationSchema>,
  submitterStaffId: string
): CreatePublicationData {
  const authors: PublicationAuthorInput[] =
    input.authors.length > 0
      ? input.authors
      : [{ kind: "INTERNAL", academicStaffId: submitterStaffId, isCorresponding: true }];

  assertUniqueInternalAuthors(authors);

  return {
    title: input.title,
    publicationType: input.publicationType,
    abstract: input.abstract ?? null,
    publicationYear: input.publicationYear ?? null,
    venue: input.venue ?? null,
    doi: parseOptionalDoi(input.doi) ?? null,
    publicationUrl: parseOptionalUrl(input.publicationUrl) ?? null,
    keywords: parseKeywords(input.keywords) ?? [],
    authors
  };
}

export function normalizeUpdatePublicationInput(
  input: z.infer<typeof updatePublicationSchema>
): UpdatePublicationData {
  if (input.authors !== undefined) {
    assertUniqueInternalAuthors(input.authors);
  }

  return {
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.publicationType !== undefined ? { publicationType: input.publicationType } : {}),
    ...(input.abstract !== undefined ? { abstract: input.abstract } : {}),
    ...(input.publicationYear !== undefined ? { publicationYear: input.publicationYear } : {}),
    ...(input.venue !== undefined ? { venue: input.venue } : {}),
    ...(input.doi !== undefined ? { doi: parseOptionalDoi(input.doi) } : {}),
    ...(input.publicationUrl !== undefined
      ? { publicationUrl: parseOptionalUrl(input.publicationUrl) }
      : {}),
    ...(input.keywords !== undefined ? { keywords: parseKeywords(input.keywords) } : {}),
    ...(input.authors !== undefined ? { authors: input.authors } : {})
  };
}

export const duplicateCheckSchema = z
  .object({
    title: z.string().trim().max(PUBLICATION_LIMITS.titleMax).optional(),
    publicationYear: nullableYearSchema,
    doi: nullableStringSchema,
    excludePublicationId: z.string().guid().optional()
  })
  .strict();

export const verifyPublicationSchema = z
  .object({
    expectedRevision: z
      .number({ error: (issue) => issue.input === undefined ? "Expected submission revision is required." : undefined })
      .int()
      .min(1, "Expected submission revision must be a positive integer."),
    notes: z
      .string()
      .nullable()
      .optional()
      .transform((value) => {
        if (value === undefined || value === null) return null;
        const normalized = value.replace(/\r\n?/g, "\n").trim();
        return normalized.length > 0 ? normalized : null;
      })
      .refine(
        (value) => value === null || value.length <= PUBLICATION_LIMITS.approvalNotesMax,
        `Approval notes must be at most ${PUBLICATION_LIMITS.approvalNotesMax} characters.`
      )
  })
  .strict();

export const rejectPublicationSchema = z
  .object({
    expectedRevision: z
      .number({ error: (issue) => issue.input === undefined ? "Expected submission revision is required." : undefined })
      .int()
      .min(1, "Expected submission revision must be a positive integer."),
    reason: z
      .string({ error: (issue) => issue.input === undefined ? "A rejection reason is required." : undefined })
      .transform((value) => value.replace(/\r\n?/g, "\n").trim())
      .pipe(
        z
          .string()
          .min(
            PUBLICATION_LIMITS.rejectionReasonMin,
            `Rejection reason must be at least ${PUBLICATION_LIMITS.rejectionReasonMin} characters.`
          )
          .max(
            PUBLICATION_LIMITS.rejectionReasonMax,
            `Rejection reason must be at most ${PUBLICATION_LIMITS.rejectionReasonMax} characters.`
          )
      )
  })
  .strict();

const staffSortSchema = createSortSchema(
  ["updatedAt", "createdAt", "title", "year", "status"],
  "updatedAt",
  "desc"
);

export const staffPublicationListQuerySchema = paginationQuerySchema
  .merge(staffSortSchema)
  .extend({
    search: z
      .string()
      .trim()
      .max(200)
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    status: z
      .enum([
        "all",
        PublicationStatus.DRAFT,
        PublicationStatus.PENDING,
        PublicationStatus.VERIFIED,
        PublicationStatus.REJECTED
      ])
      .default("all"),
    publicationType: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .pipe(publicationTypeSchema.optional()),
    publicationYear: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? Number(v) : undefined))
      .pipe(
        z
          .number()
          .int()
          .min(PUBLICATION_LIMITS.minYear)
          .max(2100)
          .optional()
      ),
    relationship: z.enum(["all", "submitted", "coauthored"]).default("all")
  });

const adminSortSchema = createSortSchema(
  ["submittedAt", "createdAt", "title", "year", "status"],
  "submittedAt",
  "asc"
);

export const adminPublicationListQuerySchema = paginationQuerySchema
  .merge(adminSortSchema)
  .extend({
    search: z
      .string()
      .trim()
      .max(200)
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    status: z
      .enum(["all", "PENDING", "VERIFIED", "REJECTED"])
      .default("PENDING"),
    publicationType: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .pipe(publicationTypeSchema.optional()),
    publicationYear: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? Number(v) : undefined))
      .pipe(
        z
          .number()
          .int()
          .min(PUBLICATION_LIMITS.minYear)
          .max(2100)
          .optional()
      ),
    facultyId: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .pipe(z.string().guid("Invalid faculty identifier.").optional()),
    departmentId: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .pipe(z.string().guid("Invalid department identifier.").optional())
  });

export const authorLookupQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(150)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  limit: z
    .preprocess((v) => (v === undefined || v === "" ? 25 : v), z.coerce.number())
    .refine((v) => Number.isInteger(v) && v >= 1 && v <= 50, {
      message: "limit must be an integer between 1 and 50"
    })
});

export type CreatePublicationInput = z.infer<typeof createPublicationSchema>;
export type UpdatePublicationInput = z.infer<typeof updatePublicationSchema>;
export type DuplicateCheckInput = z.infer<typeof duplicateCheckSchema>;
export type VerifyPublicationInput = z.infer<typeof verifyPublicationSchema>;
export type RejectPublicationInput = z.infer<typeof rejectPublicationSchema>;
export type StaffPublicationListQuery = z.infer<typeof staffPublicationListQuerySchema>;
export type AdminPublicationListQuery = z.infer<typeof adminPublicationListQuerySchema>;
export type AuthorLookupQuery = z.infer<typeof authorLookupQuerySchema>;
