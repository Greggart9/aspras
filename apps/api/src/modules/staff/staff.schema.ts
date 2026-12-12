import { UserStatus } from "@prisma/client";
import { z } from "zod";
import { normalizeEmail } from "../../utils/normalization";
import { createSortSchema, paginationQuerySchema } from "../../utils/pagination";
import { ACADEMIC_RANKS, ACADEMIC_TITLES } from "./staff.constants";

function normalizePersonName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function normalizeStaffCode(value: string): string {
  return value.trim();
}

const requiredNameField = (label: string) =>
  z
    .string({ error: (issue) => issue.input === undefined ? `${label} is required.` : undefined })
    .transform(normalizePersonName)
    .pipe(
      z
        .string()
        .min(1, `${label} is required.`)
        .max(100, `${label} must be at most 100 characters.`)
    );

const optionalMiddleNameField = z
  .string()
  .max(100, "Middle name must be at most 100 characters.")
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const normalized = normalizePersonName(value);
    return normalized.length > 0 ? normalized : null;
  });

const optionalTitleField = z
  .union([z.enum(ACADEMIC_TITLES), z.literal(""), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return value;
  });

const emailField = z
  .string({ error: (issue) => issue.input === undefined ? "Institutional email address is required." : undefined })
  .trim()
  .min(1, "Institutional email address is required.")
  .email("Enter a valid email address.")
  .max(254, "Email address is too long.")
  .transform(normalizeEmail);

const staffCodeField = z
  .string({ error: (issue) => issue.input === undefined ? "Institutional staff identifier is required." : undefined })
  .transform(normalizeStaffCode)
  .pipe(
    z
      .string()
      .min(2, "Staff identifier must be at least 2 characters.")
      .max(50, "Staff identifier must be at most 50 characters.")
  );

const academicRankField = z.enum(ACADEMIC_RANKS, {
  error: "Select a supported academic rank."
});

export const staffIdParamSchema = z.object({
  id: z.string().guid("Invalid staff identifier format.")
});

export const createStaffSchema = z
  .object({
    academicTitle: optionalTitleField,
    firstName: requiredNameField("First name"),
    middleName: optionalMiddleNameField,
    lastName: requiredNameField("Last name"),
    email: emailField,
    staffCode: staffCodeField,
    departmentId: z
      .string({ error: (issue) => issue.input === undefined ? "Select an active department." : undefined })
      .guid("Select a valid department."),
    academicRank: academicRankField,
    sendInvitation: z.boolean().default(true)
  })
  .strict();

export const updateStaffSchema = z
  .object({
    academicTitle: optionalTitleField,
    firstName: requiredNameField("First name").optional(),
    middleName: optionalMiddleNameField,
    lastName: requiredNameField("Last name").optional(),
    email: emailField.optional(),
    staffCode: staffCodeField.optional(),
    departmentId: z.string().guid("Select a valid department.").optional(),
    academicRank: academicRankField.optional()
  })
  .strict()
  .refine(
    (data) =>
      data.academicTitle !== undefined ||
      data.firstName !== undefined ||
      data.middleName !== undefined ||
      data.lastName !== undefined ||
      data.email !== undefined ||
      data.staffCode !== undefined ||
      data.departmentId !== undefined ||
      data.academicRank !== undefined,
    { message: "Provide at least one official field to update." }
  );

const staffSortSchema = createSortSchema(
  ["name", "staffCode", "academicRank", "status", "createdAt", "updatedAt"],
  "name",
  "asc"
);

export const staffListQuerySchema = paginationQuerySchema
  .merge(staffSortSchema)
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
    departmentId: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value && value.length > 0 ? value : undefined))
      .pipe(z.string().guid("Invalid department filter identifier.").optional()),
    academicRank: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value && value.length > 0 ? value : undefined))
      .pipe(academicRankField.optional()),
    status: z
      .enum(["all", UserStatus.ACTIVE, UserStatus.INVITED, UserStatus.INACTIVE])
      .default("all")
  });

export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type StaffListQuery = z.infer<typeof staffListQuerySchema>;
