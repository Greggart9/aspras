import { z } from "zod";

export const ORG_NAME_MIN = 2;
export const ORG_NAME_MAX = 150;
export const ORG_CODE_MIN = 2;
export const ORG_CODE_MAX = 20;
export const ORG_DESCRIPTION_MAX = 500;
export const ORG_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]*$/;

const nameSchema = z
  .string()
  .transform((value) => value.trim().replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(ORG_NAME_MIN, `Name must be at least ${ORG_NAME_MIN} characters.`)
      .max(ORG_NAME_MAX, `Name must be at most ${ORG_NAME_MAX} characters.`)
  );

const codeSchema = z
  .string()
  .transform((value) => value.trim().toUpperCase())
  .pipe(
    z
      .string()
      .min(ORG_CODE_MIN, `Code must be at least ${ORG_CODE_MIN} characters.`)
      .max(ORG_CODE_MAX, `Code must be at most ${ORG_CODE_MAX} characters.`)
      .regex(
        ORG_CODE_PATTERN,
        "Code must start with a letter or number and use only uppercase letters, numbers, hyphens, or underscores."
      )
  );

const descriptionSchema = z
  .string()
  .max(ORG_DESCRIPTION_MAX, `Description must be at most ${ORG_DESCRIPTION_MAX} characters.`)
  .optional()
  .default("");

export const facultyFormSchema = z.object({
  name: nameSchema,
  code: codeSchema,
  description: descriptionSchema
});

export const departmentFormSchema = z.object({
  name: nameSchema,
  code: codeSchema,
  facultyId: z.string().min(1, "Select an active faculty.").guid("Select a valid faculty."),
  description: descriptionSchema
});

export type FacultyFormValues = z.input<typeof facultyFormSchema>;
export type FacultyFormOutput = z.output<typeof facultyFormSchema>;
export type DepartmentFormValues = z.input<typeof departmentFormSchema>;
export type DepartmentFormOutput = z.output<typeof departmentFormSchema>;
