import { z } from "zod";
import {
  normalizeOptionalDescription,
  normalizeOrganizationCode,
  normalizeOrganizationName
} from "../../utils/normalization";
import { createSortSchema, paginationQuerySchema } from "../../utils/pagination";

export const ORG_NAME_MIN_LENGTH = 2;
export const ORG_NAME_MAX_LENGTH = 150;
export const ORG_CODE_MIN_LENGTH = 2;
export const ORG_CODE_MAX_LENGTH = 20;
export const ORG_DESCRIPTION_MAX_LENGTH = 500;
export const ORG_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]*$/;

export const organizationNameField = z
  .string({ error: (issue) => issue.input === undefined ? "Name is required." : undefined })
  .transform(normalizeOrganizationName)
  .pipe(
    z
      .string()
      .min(ORG_NAME_MIN_LENGTH, `Name must be at least ${ORG_NAME_MIN_LENGTH} characters.`)
      .max(ORG_NAME_MAX_LENGTH, `Name must be at most ${ORG_NAME_MAX_LENGTH} characters.`)
  );

export const organizationCodeField = z
  .string({ error: (issue) => issue.input === undefined ? "Code is required." : undefined })
  .transform(normalizeOrganizationCode)
  .pipe(
    z
      .string()
      .min(ORG_CODE_MIN_LENGTH, `Code must be at least ${ORG_CODE_MIN_LENGTH} characters.`)
      .max(ORG_CODE_MAX_LENGTH, `Code must be at most ${ORG_CODE_MAX_LENGTH} characters.`)
      .regex(
        ORG_CODE_REGEX,
        "Code must start with a letter or number and use only uppercase letters, numbers, hyphens, or underscores."
      )
  );

export const organizationDescriptionField = z
  .string()
  .max(
    ORG_DESCRIPTION_MAX_LENGTH,
    `Description must be at most ${ORG_DESCRIPTION_MAX_LENGTH} characters.`
  )
  .nullable()
  .optional()
  .transform((value) => normalizeOptionalDescription(value));

export const entityIdParamSchema = z.object({
  id: z.string().guid("Invalid identifier format.")
});

export const createFacultySchema = z
  .object({
    name: organizationNameField,
    code: organizationCodeField,
    description: organizationDescriptionField
  })
  .strict();

export const updateFacultySchema = z
  .object({
    name: organizationNameField.optional(),
    code: organizationCodeField.optional(),
    description: organizationDescriptionField
  })
  .strict()
  .refine(
    (data) =>
      data.name !== undefined || data.code !== undefined || data.description !== undefined,
    { message: "Provide at least one field to update." }
  );

const facultySortSchema = createSortSchema(["name", "code", "createdAt", "updatedAt"], "name", "asc");

export const facultyListQuerySchema = paginationQuerySchema
  .merge(facultySortSchema)
  .extend({
    search: z
      .string()
      .trim()
      .max(150, "Search query must be at most 150 characters.")
      .optional()
      .transform((value) => (value && value.length > 0 ? value : undefined)),
    status: z.enum(["all", "active", "archived"]).default("all")
  });

export type CreateFacultyInput = z.infer<typeof createFacultySchema>;
export type UpdateFacultyInput = z.infer<typeof updateFacultySchema>;
export type FacultyListQuery = z.infer<typeof facultyListQuerySchema>;
