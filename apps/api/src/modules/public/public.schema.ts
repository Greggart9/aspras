import { PublicationType } from "@prisma/client";
import { ACADEMIC_RANKS, type AcademicRank } from "../staff/staff.constants";
import { z } from "zod";
import { hasDisallowedControlChars } from "../staff/profile-validators";

export const PUBLIC_STAFF_SEARCH_MAX_LENGTH = 300;
export const PUBLIC_PUBLICATION_SEARCH_MAX_LENGTH = 150;
export const PUBLIC_STAFF_DEFAULT_LIMIT = 12;
export const PUBLIC_STAFF_MAX_LIMIT = 50;
export const PUBLIC_STAFF_PUBS_DEFAULT_LIMIT = 6;
export const PUBLIC_STAFF_PUBS_MAX_LIMIT = 24;
export const PUBLIC_PUBLICATION_DEFAULT_LIMIT = 12;
export const PUBLIC_PUBLICATION_MAX_LIMIT = 50;

export const PUBLIC_STAFF_SEARCH_MODES = ["standard", "intelligent"] as const;
export type PublicStaffSearchMode = (typeof PUBLIC_STAFF_SEARCH_MODES)[number];

export const PUBLIC_STAFF_SORT_OPTIONS = ["relevance", "name_asc", "name_desc"] as const;
export type PublicStaffSortOption = (typeof PUBLIC_STAFF_SORT_OPTIONS)[number];

export const PUBLIC_PUBLICATION_SORT_OPTIONS = [
  "relevance",
  "year_desc",
  "year_asc",
  "title_asc",
  "verified_desc"
] as const;
export type PublicPublicationSortOption = (typeof PUBLIC_PUBLICATION_SORT_OPTIONS)[number];

const optionalUuidParam = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined))
  .refine((value) => value === undefined || z.string().uuid().safeParse(value).success, {
    message: "Must be a valid UUID."
  });

export const publicStaffIdParamSchema = z.object({
  id: z.string().uuid("Invalid academic staff identifier.")
});

export const publicStaffDirectoryQuerySchema = z.object({
  q: z
    .string()
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      const normalized = value.trim().replace(/\s+/g, " ");
      return normalized.length > 0 ? normalized : undefined;
    })
    .refine(
      (value) => value === undefined || value.length <= PUBLIC_STAFF_SEARCH_MAX_LENGTH,
      `Search query must be at most ${PUBLIC_STAFF_SEARCH_MAX_LENGTH} characters.`
    )
    .refine(
      (value) => value === undefined || !hasDisallowedControlChars(value),
      "Search query contains unsupported control characters."
    ),
  facultyId: optionalUuidParam,
  departmentId: optionalUuidParam,
  rank: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined))
    .refine(
      (value): value is AcademicRank | undefined =>
        value === undefined || (ACADEMIC_RANKS as readonly string[]).includes(value),
      "Unsupported academic rank filter."
    ),
  specialization: z
    .string()
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      const normalized = value.trim().replace(/\s+/g, " ");
      return normalized.length > 0 ? normalized : undefined;
    })
    .refine(
      (value) => value === undefined || value.length <= 100,
      "Specialization filter must be at most 100 characters."
    )
    .refine(
      (value) => value === undefined || !hasDisallowedControlChars(value),
      "Specialization filter contains unsupported control characters."
    ),
  researchArea: optionalUuidParam,
  publicationResearchAreaId: optionalUuidParam,
  mode: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : "standard"))
    .refine(
      (value): value is PublicStaffSearchMode =>
        (PUBLIC_STAFF_SEARCH_MODES as readonly string[]).includes(value),
      "Unsupported search mode. Allowed values: standard, intelligent."
    ),
  sort: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined))
    .refine(
      (value): value is PublicStaffSortOption | undefined =>
        value === undefined || (PUBLIC_STAFF_SORT_OPTIONS as readonly string[]).includes(value),
      "Unsupported sort option. Allowed values: relevance, name_asc, name_desc."
    ),
  page: z
    .preprocess((value) => (value === undefined || value === "" ? 1 : value), z.coerce.number())
    .refine((value) => Number.isInteger(value) && value >= 1, {
      message: "page must be an integer greater than or equal to 1."
    }),
  limit: z
    .preprocess(
      (value) => (value === undefined || value === "" ? PUBLIC_STAFF_DEFAULT_LIMIT : value),
      z.coerce.number()
    )
    .refine(
      (value) => Number.isInteger(value) && value >= 1 && value <= PUBLIC_STAFF_MAX_LIMIT,
      {
        message: `limit must be an integer between 1 and ${PUBLIC_STAFF_MAX_LIMIT}.`
      }
    )
});

export const publicStaffPublicationsQuerySchema = z.object({
  page: z
    .preprocess((value) => (value === undefined || value === "" ? 1 : value), z.coerce.number())
    .refine((value) => Number.isInteger(value) && value >= 1, {
      message: "page must be an integer greater than or equal to 1."
    }),
  limit: z
    .preprocess(
      (value) =>
        value === undefined || value === "" ? PUBLIC_STAFF_PUBS_DEFAULT_LIMIT : value,
      z.coerce.number()
    )
    .refine(
      (value) => Number.isInteger(value) && value >= 1 && value <= PUBLIC_STAFF_PUBS_MAX_LIMIT,
      {
        message: `limit must be an integer between 1 and ${PUBLIC_STAFF_PUBS_MAX_LIMIT}.`
      }
    )
});

export const publicPublicationIdParamSchema = z.object({
  id: z.string().uuid("Invalid publication identifier.")
});

const optionalPublicationYearParam = z
  .preprocess(
    (value) => (value === undefined || value === "" ? undefined : value),
    z.coerce.number().int("Year must be a whole number.").optional()
  )
  .refine(
    (value) =>
      value === undefined || (value >= 1950 && value <= new Date().getUTCFullYear()),
    "Year must be between 1950 and the current year."
  );

export const publicPublicationDirectoryQuerySchema = z
  .object({
    q: z
      .string()
      .optional()
      .transform((value) => {
        if (value === undefined) return undefined;
        const normalized = value.trim().replace(/\s+/g, " ");
        return normalized.length > 0 ? normalized : undefined;
      })
      .refine(
        (value) => value === undefined || value.length <= PUBLIC_PUBLICATION_SEARCH_MAX_LENGTH,
        `Search query must be at most ${PUBLIC_PUBLICATION_SEARCH_MAX_LENGTH} characters.`
      )
      .refine(
        (value) => value === undefined || !hasDisallowedControlChars(value),
        "Search query contains unsupported control characters."
      ),
    type: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value && value.length > 0 ? value : undefined))
      .refine(
        (value): value is PublicationType | undefined =>
          value === undefined ||
          (Object.values(PublicationType) as string[]).includes(value),
        "Unsupported publication type filter."
      ),
    year: optionalPublicationYearParam,
    fromYear: optionalPublicationYearParam,
    toYear: optionalPublicationYearParam,
    facultyId: optionalUuidParam,
    departmentId: optionalUuidParam,
    authorId: optionalUuidParam,
    researchArea: optionalUuidParam,
    sort: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value && value.length > 0 ? value : undefined))
      .refine(
        (value): value is PublicPublicationSortOption | undefined =>
          value === undefined ||
          (PUBLIC_PUBLICATION_SORT_OPTIONS as readonly string[]).includes(value),
        "Unsupported sort option. Allowed values: relevance, year_desc, year_asc, title_asc, verified_desc."
      ),
    page: z
      .preprocess((value) => (value === undefined || value === "" ? 1 : value), z.coerce.number())
      .refine((value) => Number.isInteger(value) && value >= 1, {
        message: "page must be an integer greater than or equal to 1."
      }),
    limit: z
      .preprocess(
        (value) => (value === undefined || value === "" ? PUBLIC_PUBLICATION_DEFAULT_LIMIT : value),
        z.coerce.number()
      )
      .refine(
        (value) => Number.isInteger(value) && value >= 1 && value <= PUBLIC_PUBLICATION_MAX_LIMIT,
        {
          message: `limit must be an integer between 1 and ${PUBLIC_PUBLICATION_MAX_LIMIT}.`
        }
      )
  })
  .superRefine((data, ctx) => {
    if (data.fromYear !== undefined && data.toYear !== undefined && data.fromYear > data.toYear) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["toYear"],
        message: "End year cannot be earlier than start year."
      });
    }
  });

export type PublicStaffDirectoryQuery = z.infer<typeof publicStaffDirectoryQuerySchema>;
export type PublicStaffPublicationsQuery = z.infer<typeof publicStaffPublicationsQuerySchema>;
export type PublicPublicationDirectoryQuery = z.infer<typeof publicPublicationDirectoryQuerySchema>;
