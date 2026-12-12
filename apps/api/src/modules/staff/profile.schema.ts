import { z } from "zod";
import { AppError } from "../../utils/api-error";
import { paginationQuerySchema } from "../../utils/pagination";
import {
  BIOGRAPHY_MAX_LENGTH,
  MAX_MANUAL_RESEARCH_INTERESTS,
  normalizeAndValidateBiography,
  normalizeAndValidateGoogleScholarUrl,
  normalizeAndValidateOrcid
} from "./profile-validators";

export const RESTRICTED_OFFICIAL_PROFILE_FIELDS = new Set([
  "staffCode",
  "staffId",
  "firstName",
  "middleName",
  "lastName",
  "academicTitle",
  "email",
  "departmentId",
  "department",
  "facultyId",
  "faculty",
  "academicRank",
  "role",
  "status",
  "password",
  "passwordHash",
  "userId",
  "id"
]);

export function assertNoRestrictedProfileFields(body: unknown): void {
  if (!body || typeof body !== "object" || Array.isArray(body)) return;
  const restrictedFound = Object.keys(body as Record<string, unknown>).filter((key) =>
    RESTRICTED_OFFICIAL_PROFILE_FIELDS.has(key)
  );
  if (restrictedFound.length > 0) {
    throw new AppError(
      403,
      "PROFILE_FIELD_NOT_EDITABLE",
      "Official institutional information cannot be modified through self-service profile updates.",
      restrictedFound.map((field) => ({
        field: `body.${field}`,
        message: "This field is managed by a university administrator.",
        code: "forbidden_field"
      }))
    );
  }
}

export const updateSelfProfileSchema = z
  .object({
    biography: z.string().nullable().optional(),
    orcid: z.string().nullable().optional(),
    googleScholarUrl: z.string().nullable().optional()
  })
  .strict()
  .refine(
    (data) =>
      data.biography !== undefined ||
      data.orcid !== undefined ||
      data.googleScholarUrl !== undefined,
    { message: "Provide at least one profile field to update." }
  );

export function parseValidatedProfileUpdate(input: z.infer<typeof updateSelfProfileSchema>): {
  biography?: string | null;
  orcid?: string | null;
  googleScholarUrl?: string | null;
} {
  const result: {
    biography?: string | null;
    orcid?: string | null;
    googleScholarUrl?: string | null;
  } = {};

  if (input.biography !== undefined) {
    if (input.biography === null) {
      result.biography = null;
    } else {
      const checked = normalizeAndValidateBiography(input.biography);
      if (!checked.ok) {
        throw new AppError(400, "VALIDATION_ERROR", checked.message, [
          {
            field: "body.biography",
            message: checked.message,
            code: input.biography.trim().length > BIOGRAPHY_MAX_LENGTH ? "too_big" : "custom"
          }
        ]);
      }
      result.biography = checked.value;
    }
  }

  if (input.orcid !== undefined) {
    if (input.orcid === null || input.orcid.trim() === "") {
      result.orcid = null;
    } else {
      const checked = normalizeAndValidateOrcid(input.orcid);
      if (!checked.ok) {
        throw new AppError(400, "INVALID_ORCID", checked.message, [
          { field: "body.orcid", message: checked.message, code: "custom" }
        ]);
      }
      result.orcid = checked.value;
    }
  }

  if (input.googleScholarUrl !== undefined) {
    if (input.googleScholarUrl === null || input.googleScholarUrl.trim() === "") {
      result.googleScholarUrl = null;
    } else {
      const checked = normalizeAndValidateGoogleScholarUrl(input.googleScholarUrl);
      if (!checked.ok) {
        throw new AppError(400, "INVALID_PROFESSIONAL_URL", checked.message, [
          { field: "body.googleScholarUrl", message: checked.message, code: "custom" }
        ]);
      }
      result.googleScholarUrl = checked.value;
    }
  }

  return result;
}

export const updateProfilePreferencesSchema = z
  .object({
    isProfilePublic: z.boolean().optional(),
    publicEmail: z.boolean().optional()
  })
  .strict()
  .refine(
    (data) => data.isProfilePublic !== undefined || data.publicEmail !== undefined,
    { message: "Provide at least one visibility preference to update." }
  );

function normalizeSingleLineText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

const qualificationText = (label: string, max: number) =>
  z
    .string({ error: (issue) => issue.input === undefined ? `${label} is required.` : undefined })
    .transform(normalizeSingleLineText)
    .pipe(
      z
        .string()
        .min(1, `${label} is required.`)
        .max(max, `${label} must be at most ${max} characters.`)
    );

const qualificationDescriptionField = z
  .string()
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const normalized = value.replace(/\r\n?/g, "\n").trim();
    return normalized.length > 0 ? normalized : null;
  })
  .refine(
    (value) => value === undefined || value === null || value.length <= 500,
    "Description must be at most 500 characters."
  );

const qualificationYearField = z
  .number({
    error: (issue) => issue.input === undefined
      ? "Year obtained is required."
      : "Year obtained must be a whole number."
  })
  .int("Year obtained must be a whole number.")
  .min(1950, "Year obtained must be 1950 or later.")
  .refine(
    (year) => year <= new Date().getUTCFullYear(),
    "Year obtained cannot be in the future."
  );

export const qualificationIdParamSchema = z.object({
  id: z.string().guid("Invalid qualification identifier.")
});

export const createQualificationSchema = z
  .object({
    degree: qualificationText("Qualification or degree", 100),
    fieldOfStudy: qualificationText("Field of study", 150),
    institution: qualificationText("Awarding institution", 200),
    year: qualificationYearField,
    description: qualificationDescriptionField
  })
  .strict()
  .transform((data) => ({
    ...data,
    description: data.description ?? null
  }));

export const updateQualificationSchema = z
  .object({
    degree: qualificationText("Qualification or degree", 100).optional(),
    fieldOfStudy: qualificationText("Field of study", 150).optional(),
    institution: qualificationText("Awarding institution", 200).optional(),
    year: qualificationYearField.optional(),
    description: qualificationDescriptionField
  })
  .strict()
  .refine(
    (data) =>
      data.degree !== undefined ||
      data.fieldOfStudy !== undefined ||
      data.institution !== undefined ||
      data.year !== undefined ||
      data.description !== undefined,
    { message: "Provide at least one qualification field to update." }
  );

export const updateResearchInterestsSchema = z
  .object({
    researchAreaIds: z.array(z.string().guid("Each research area identifier must be a valid UUID."))
  })
  .strict();

export function normalizeResearchAreaIds(ids: readonly string[]): string[] {
  const unique = Array.from(new Set(ids));
  if (unique.length > MAX_MANUAL_RESEARCH_INTERESTS) {
    throw new AppError(
      400,
      "RESEARCH_INTEREST_LIMIT_EXCEEDED",
      `You can select at most ${MAX_MANUAL_RESEARCH_INTERESTS} research interests.`,
      [
        {
          field: "body.researchAreaIds",
          message: `Select no more than ${MAX_MANUAL_RESEARCH_INTERESTS} research interests.`,
          code: "too_big"
        }
      ]
    );
  }
  return unique;
}

export const researchAreasQuerySchema = paginationQuerySchema.extend({
  limit: z
    .preprocess((value) => (value === undefined || value === "" ? 100 : value), z.coerce.number())
    .refine((value) => Number.isInteger(value) && value >= 1 && value <= 100, {
      message: "limit must be an integer between 1 and 100"
    }),
  search: z
    .string()
    .trim()
    .max(150, "Search query must be at most 150 characters.")
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined))
});

export type UpdateSelfProfileInput = z.infer<typeof updateSelfProfileSchema>;
export type UpdateProfilePreferencesInput = z.infer<typeof updateProfilePreferencesSchema>;
export type CreateQualificationInput = z.infer<typeof createQualificationSchema>;
export type UpdateQualificationInput = z.infer<typeof updateQualificationSchema>;
export type UpdateResearchInterestsInput = z.infer<typeof updateResearchInterestsSchema>;
export type ResearchAreasQuery = z.infer<typeof researchAreasQuerySchema>;
