import { AchievementCategory, ExperienceCategory } from "@prisma/client";
import { z } from "zod";
import { AppError } from "../../utils/api-error";
import { paginationQuerySchema } from "../../utils/pagination";
import {
  BIOGRAPHY_MAX_LENGTH,
  MAX_MANUAL_RESEARCH_INTERESTS,
  MAX_SPECIALIZATIONS,
  MAX_TEACHING_INTERESTS,
  normalizeAndValidateBiography,
  normalizeAndValidateGoogleScholarUrl,
  normalizeAndValidateOfficeLocation,
  normalizeAndValidateOrcid,
  normalizeAndValidateWebsiteUrl,
  normalizeProfileTagList
} from "./profile-validators";
import type { UpdateSelfProfileData } from "./profile.types";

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
    specializations: z.array(z.string()).optional(),
    teachingInterests: z.array(z.string()).optional(),
    orcid: z.string().nullable().optional(),
    googleScholarUrl: z.string().nullable().optional(),
    websiteUrl: z.string().nullable().optional(),
    officeLocation: z.string().nullable().optional()
  })
  .strict()
  .refine(
    (data) =>
      data.biography !== undefined ||
      data.specializations !== undefined ||
      data.teachingInterests !== undefined ||
      data.orcid !== undefined ||
      data.googleScholarUrl !== undefined ||
      data.websiteUrl !== undefined ||
      data.officeLocation !== undefined,
    { message: "Provide at least one profile field to update." }
  );

export const updateSpecializationsSchema = z
  .object({
    specializations: z.array(z.string())
  })
  .strict();

export function parseValidatedProfileUpdate(
  input: z.infer<typeof updateSelfProfileSchema>
): UpdateSelfProfileData {
  const result: UpdateSelfProfileData = {};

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

  if (input.specializations !== undefined) {
    const checked = normalizeProfileTagList(
      input.specializations,
      "Area of specialization",
      MAX_SPECIALIZATIONS
    );
    if (!checked.ok) {
      throw new AppError(400, "VALIDATION_ERROR", checked.message, [
        { field: "body.specializations", message: checked.message, code: "custom" }
      ]);
    }
    result.specializations = checked.value;
  }

  if (input.teachingInterests !== undefined) {
    const checked = normalizeProfileTagList(
      input.teachingInterests,
      "Teaching interest",
      MAX_TEACHING_INTERESTS
    );
    if (!checked.ok) {
      throw new AppError(400, "VALIDATION_ERROR", checked.message, [
        { field: "body.teachingInterests", message: checked.message, code: "custom" }
      ]);
    }
    result.teachingInterests = checked.value;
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

  if (input.websiteUrl !== undefined) {
    if (input.websiteUrl === null || input.websiteUrl.trim() === "") {
      result.websiteUrl = null;
    } else {
      const checked = normalizeAndValidateWebsiteUrl(input.websiteUrl);
      if (!checked.ok) {
        throw new AppError(400, "INVALID_PROFESSIONAL_URL", checked.message, [
          { field: "body.websiteUrl", message: checked.message, code: "custom" }
        ]);
      }
      result.websiteUrl = checked.value;
    }
  }

  if (input.officeLocation !== undefined) {
    if (input.officeLocation === null) {
      result.officeLocation = null;
    } else {
      const checked = normalizeAndValidateOfficeLocation(input.officeLocation);
      if (!checked.ok) {
        throw new AppError(400, "VALIDATION_ERROR", checked.message, [
          { field: "body.officeLocation", message: checked.message, code: "custom" }
        ]);
      }
      result.officeLocation = checked.value;
    }
  }

  return result;
}

export const updateProfilePreferencesSchema = z
  .object({
    isProfilePublic: z.boolean().optional(),
    publicEmail: z.boolean().optional(),
    publicOfficeLocation: z.boolean().optional()
  })
  .strict()
  .refine(
    (data) =>
      data.isProfilePublic !== undefined ||
      data.publicEmail !== undefined ||
      data.publicOfficeLocation !== undefined,
    { message: "Provide at least one visibility preference to update." }
  );

function normalizeSingleLineText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

const requiredTextField = (label: string, max: number) =>
  z
    .string(`${label} is required.`)
    .transform(normalizeSingleLineText)
    .pipe(
      z
        .string()
        .min(1, `${label} is required.`)
        .max(max, `${label} must be at most ${max} characters.`)
    );

const optionalShortTextField = (label: string, max: number) =>
  z
    .string()
    .nullable()
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      if (value === null) return null;
      const normalized = normalizeSingleLineText(value);
      return normalized.length > 0 ? normalized : null;
    })
    .refine(
      (value) => value === undefined || value === null || value.length <= max,
      `${label} must be at most ${max} characters.`
    );

const optionalDescriptionField = z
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

const validYearField = (label: string) =>
  z
    .number(`${label} must be a whole number.`)
    .int(`${label} must be a whole number.`)
    .min(1950, `${label} must be 1950 or later.`)
    .refine(
      (year) => year <= new Date().getUTCFullYear(),
      `${label} cannot be in the future.`
    );

export const profileRecordIdParamSchema = z.object({
  id: z.string().uuid("Invalid record identifier.")
});

export const qualificationIdParamSchema = profileRecordIdParamSchema;

export const createQualificationSchema = z
  .object({
    degree: requiredTextField("Qualification or degree", 100),
    fieldOfStudy: requiredTextField("Field of study", 150),
    institution: requiredTextField("Awarding institution", 200),
    year: validYearField("Year obtained"),
    description: optionalDescriptionField
  })
  .strict()
  .transform((data) => ({
    ...data,
    description: data.description ?? null
  }));

export const updateQualificationSchema = z
  .object({
    degree: requiredTextField("Qualification or degree", 100).optional(),
    fieldOfStudy: requiredTextField("Field of study", 150).optional(),
    institution: requiredTextField("Awarding institution", 200).optional(),
    year: validYearField("Year obtained").optional(),
    description: optionalDescriptionField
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

// Courses taught schemas
export const createCourseSchema = z
  .object({
    title: requiredTextField("Course title", 150),
    code: optionalShortTextField("Course code", 30),
    level: optionalShortTextField("Course level", 60),
    description: optionalDescriptionField
  })
  .strict()
  .transform((data) => ({
    title: data.title,
    code: data.code ?? null,
    level: data.level ?? null,
    description: data.description ?? null
  }));

export const updateCourseSchema = z
  .object({
    title: requiredTextField("Course title", 150).optional(),
    code: optionalShortTextField("Course code", 30),
    level: optionalShortTextField("Course level", 60),
    description: optionalDescriptionField
  })
  .strict()
  .refine(
    (data) =>
      data.title !== undefined ||
      data.code !== undefined ||
      data.level !== undefined ||
      data.description !== undefined,
    { message: "Provide at least one course field to update." }
  );

// Academic & professional experience schemas
const experienceCategorySchema = z.nativeEnum(ExperienceCategory);

export const createExperienceSchema = z
  .object({
    role: requiredTextField("Role or position", 150),
    institution: requiredTextField("Institution or organization", 200),
    category: experienceCategorySchema.default(ExperienceCategory.ACADEMIC),
    startYear: validYearField("Start year"),
    endYear: validYearField("End year").nullable().optional(),
    isCurrent: z.boolean().default(false),
    description: optionalDescriptionField
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.isCurrent && data.endYear !== null && data.endYear !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endYear"],
        message: "Leave end year blank for a current position."
      });
    }
    if (!data.isCurrent && data.endYear != null && data.endYear < data.startYear) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endYear"],
        message: "End year cannot precede start year."
      });
    }
  })
  .transform((data) => ({
    role: data.role,
    institution: data.institution,
    category: data.category,
    startYear: data.startYear,
    endYear: data.isCurrent ? null : (data.endYear ?? null),
    isCurrent: data.isCurrent,
    description: data.description ?? null
  }));

export const updateExperienceSchema = z
  .object({
    role: requiredTextField("Role or position", 150).optional(),
    institution: requiredTextField("Institution or organization", 200).optional(),
    category: experienceCategorySchema.optional(),
    startYear: validYearField("Start year").optional(),
    endYear: validYearField("End year").nullable().optional(),
    isCurrent: z.boolean().optional(),
    description: optionalDescriptionField
  })
  .strict()
  .refine(
    (data) =>
      data.role !== undefined ||
      data.institution !== undefined ||
      data.category !== undefined ||
      data.startYear !== undefined ||
      data.endYear !== undefined ||
      data.isCurrent !== undefined ||
      data.description !== undefined,
    { message: "Provide at least one experience field to update." }
  );

// Professional achievement schemas
const achievementCategorySchema = z.nativeEnum(AchievementCategory);

export const createAchievementSchema = z
  .object({
    title: requiredTextField("Achievement title", 150),
    issuer: requiredTextField("Issuing institution or organization", 200),
    category: achievementCategorySchema.default(AchievementCategory.AWARD),
    year: validYearField("Year").nullable().optional(),
    description: optionalDescriptionField
  })
  .strict()
  .transform((data) => ({
    title: data.title,
    issuer: data.issuer,
    category: data.category,
    year: data.year ?? null,
    description: data.description ?? null
  }));

export const updateAchievementSchema = z
  .object({
    title: requiredTextField("Achievement title", 150).optional(),
    issuer: requiredTextField("Issuing institution or organization", 200).optional(),
    category: achievementCategorySchema.optional(),
    year: validYearField("Year").nullable().optional(),
    description: optionalDescriptionField
  })
  .strict()
  .refine(
    (data) =>
      data.title !== undefined ||
      data.issuer !== undefined ||
      data.category !== undefined ||
      data.year !== undefined ||
      data.description !== undefined,
    { message: "Provide at least one achievement field to update." }
  );

export const updateResearchInterestsSchema = z
  .object({
    researchAreaIds: z.array(z.string().uuid("Each research area identifier must be a valid UUID."))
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
export type UpdateSpecializationsInput = z.infer<typeof updateSpecializationsSchema>;
export type UpdateProfilePreferencesInput = z.infer<typeof updateProfilePreferencesSchema>;
export type CreateQualificationInput = z.infer<typeof createQualificationSchema>;
export type UpdateQualificationInput = z.infer<typeof updateQualificationSchema>;
export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type CreateExperienceInput = z.infer<typeof createExperienceSchema>;
export type UpdateExperienceInput = z.infer<typeof updateExperienceSchema>;
export type CreateAchievementInput = z.infer<typeof createAchievementSchema>;
export type UpdateAchievementInput = z.infer<typeof updateAchievementSchema>;
export type UpdateResearchInterestsInput = z.infer<typeof updateResearchInterestsSchema>;
export type ResearchAreasQuery = z.infer<typeof researchAreasQuerySchema>;
