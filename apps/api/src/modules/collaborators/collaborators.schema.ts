import { z } from "zod";
import { hasDisallowedControlChars } from "../staff/profile-validators";
import { ACADEMIC_RANKS, type AcademicRank } from "../staff/staff.constants";
import {
  COLLABORATOR_DEFAULT_LIMIT,
  COLLABORATOR_MAX_LIMIT
} from "./recommendation-configuration";

export const COLLABORATOR_CATEGORIES = [
  "all",
  "new",
  "previous_coauthors",
  "cross_department",
  "cross_faculty"
] as const;

export type CollaboratorCategory = (typeof COLLABORATOR_CATEGORIES)[number];

const optionalUuidParam = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined))
  .refine((value) => value === undefined || z.string().uuid().safeParse(value).success, {
    message: "Must be a valid UUID."
  });

export const collaboratorRecommendationsQuerySchema = z.object({
  category: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : "all"))
    .refine(
      (value): value is CollaboratorCategory =>
        (COLLABORATOR_CATEGORIES as readonly string[]).includes(value),
      "Unsupported recommendation category. Allowed values: all, new, previous_coauthors, cross_department, cross_faculty."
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
  page: z
    .preprocess((value) => (value === undefined || value === "" ? 1 : value), z.coerce.number())
    .refine((value) => Number.isInteger(value) && value >= 1, {
      message: "page must be an integer greater than or equal to 1."
    }),
  limit: z
    .preprocess(
      (value) =>
        value === undefined || value === "" ? COLLABORATOR_DEFAULT_LIMIT : value,
      z.coerce.number()
    )
    .refine(
      (value) =>
        Number.isInteger(value) && value >= 1 && value <= COLLABORATOR_MAX_LIMIT,
      {
        message: `limit must be an integer between 1 and ${COLLABORATOR_MAX_LIMIT}.`
      }
    )
});

export type CollaboratorRecommendationsQuery = z.infer<
  typeof collaboratorRecommendationsQuerySchema
>;
