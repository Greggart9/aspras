import { z } from "zod";
import { createSortSchema, paginationQuerySchema } from "../../utils/pagination";
import {
  organizationCodeField,
  organizationDescriptionField,
  organizationNameField
} from "../faculties/faculty.schema";

export const createDepartmentSchema = z
  .object({
    name: organizationNameField,
    code: organizationCodeField,
    facultyId: z
      .string({ error: (issue) => issue.input === undefined ? "Select a faculty." : undefined })
      .guid("Select a valid faculty."),
    description: organizationDescriptionField
  })
  .strict();

export const updateDepartmentSchema = z
  .object({
    name: organizationNameField.optional(),
    code: organizationCodeField.optional(),
    facultyId: z.string().guid("Select a valid faculty.").optional(),
    description: organizationDescriptionField
  })
  .strict()
  .refine(
    (data) =>
      data.name !== undefined ||
      data.code !== undefined ||
      data.facultyId !== undefined ||
      data.description !== undefined,
    { message: "Provide at least one field to update." }
  );

const departmentSortSchema = createSortSchema(
  ["name", "code", "createdAt", "updatedAt"],
  "name",
  "asc"
);

export const departmentListQuerySchema = paginationQuerySchema
  .merge(departmentSortSchema)
  .extend({
    search: z
      .string()
      .trim()
      .max(150, "Search query must be at most 150 characters.")
      .optional()
      .transform((value) => (value && value.length > 0 ? value : undefined)),
    facultyId: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value && value.length > 0 ? value : undefined))
      .pipe(z.string().guid("Invalid faculty filter identifier.").optional()),
    status: z.enum(["all", "active", "archived"]).default("all")
  });

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
export type DepartmentListQuery = z.infer<typeof departmentListQuerySchema>;
