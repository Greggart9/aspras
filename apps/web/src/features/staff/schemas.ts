import { z } from "zod";
import { ACADEMIC_RANKS, ACADEMIC_TITLES } from "@/features/staff/constants";

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export const staffFormSchema = z.object({
  academicTitle: z.union([z.enum(ACADEMIC_TITLES), z.literal("")]).default(""),
  firstName: z
    .string()
    .transform(normalizeName)
    .pipe(
      z
        .string()
        .min(1, "First name is required.")
        .max(100, "First name must be at most 100 characters.")
    ),
  middleName: z
    .string()
    .max(100, "Middle name must be at most 100 characters.")
    .optional()
    .default(""),
  lastName: z
    .string()
    .transform(normalizeName)
    .pipe(
      z
        .string()
        .min(1, "Last name is required.")
        .max(100, "Last name must be at most 100 characters.")
    ),
  email: z
    .string()
    .trim()
    .min(1, "Institutional email address is required.")
    .email("Enter a valid institutional email address.")
    .max(254, "Email address is too long."),
  staffCode: z
    .string()
    .trim()
    .min(2, "Staff identifier must be at least 2 characters.")
    .max(50, "Staff identifier must be at most 50 characters."),
  facultyFilterId: z.string().optional().default(""),
  departmentId: z
    .string()
    .min(1, "Select an active department.")
    .guid("Select a valid department."),
  academicRank: z.enum(ACADEMIC_RANKS, {
    error: "Select an academic rank."
  }),
  sendInvitation: z.boolean().default(true)
});

export type StaffFormInput = z.input<typeof staffFormSchema>;
export type StaffFormOutput = z.output<typeof staffFormSchema>;
