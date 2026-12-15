import { z } from "zod";
import { PUBLICATION_TYPES } from "../publications/publication.constants";
import { ACADEMIC_RANKS } from "../staff/staff.constants";
import {
  ANALYTICS_MAX_YEAR_SPAN,
  ANALYTICS_MIN_YEAR,
  getAnalyticsMaxYear
} from "./analytics.constants";

const optionalTrimmedString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().uuid("Must be a valid identifier.").optional()
);

const optionalYearParam = (label: string) =>
  z.preprocess(
    (value) => {
      if (value === undefined || value === null || value === "") return undefined;
      if (typeof value === "number") return value;
      if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
        return Number(value.trim());
      }
      return value;
    },
    z
      .number({
        error: () => `${label} must be a valid integer year.`
      })
      .int(`${label} must be a whole integer year.`)
      .min(ANALYTICS_MIN_YEAR, `${label} must be ${ANALYTICS_MIN_YEAR} or later.`)
      .refine((year) => year <= getAnalyticsMaxYear(), {
        message: `${label} cannot exceed ${getAnalyticsMaxYear()}.`
      })
      .optional()
  );

function addYearRangeValidation(
  value: { startYear?: number; endYear?: number },
  ctx: z.RefinementCtx
): void {
  if (
    value.startYear !== undefined &&
    value.endYear !== undefined &&
    value.startYear > value.endYear
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["startYear"],
      message: "Start year cannot be greater than end year."
    });
  }
  if (
    value.startYear !== undefined &&
    value.endYear !== undefined &&
    value.endYear - value.startYear + 1 > ANALYTICS_MAX_YEAR_SPAN
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["endYear"],
      message: `Reporting year span cannot exceed ${ANALYTICS_MAX_YEAR_SPAN} years.`
    });
  }
}

export const STAFF_ANALYTICS_EXPORT_TYPES = [
  "verified_publications",
  "research_areas",
  "coauthors"
] as const;

export type StaffAnalyticsExportType = (typeof STAFF_ANALYTICS_EXPORT_TYPES)[number];

export const ADMIN_ANALYTICS_EXPORT_TYPES = [
  "academic_staff_summary",
  "verified_publications_summary",
  "research_area_distribution",
  "faculty_participation",
  "department_participation",
  "coauthorship_summary"
] as const;

export type AdminAnalyticsExportType = (typeof ADMIN_ANALYTICS_EXPORT_TYPES)[number];

const staffAnalyticsBaseObject = z.object({
  startYear: optionalYearParam("Start year"),
  endYear: optionalYearParam("End year")
});

export const staffAnalyticsQuerySchema = staffAnalyticsBaseObject
  .strict()
  .superRefine(addYearRangeValidation);

export const staffAnalyticsExportQuerySchema = staffAnalyticsBaseObject
  .extend({
    reportType: z.enum(STAFF_ANALYTICS_EXPORT_TYPES)
  })
  .strict()
  .superRefine(addYearRangeValidation);

const optionalRankParam = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.enum(ACADEMIC_RANKS).optional()
);

const optionalPublicationTypeParam = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.enum(PUBLICATION_TYPES).optional()
);

export const adminStaffAnalyticsQuerySchema = z
  .object({
    facultyId: optionalTrimmedString,
    departmentId: optionalTrimmedString,
    rank: optionalRankParam,
    accountStatus: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.enum(["all", "ACTIVE", "INVITED", "INACTIVE"]).default("all")
    )
  })
  .strict();

const adminResearchAnalyticsBaseObject = z.object({
  startYear: optionalYearParam("Start year"),
  endYear: optionalYearParam("End year"),
  facultyId: optionalTrimmedString,
  departmentId: optionalTrimmedString,
  rank: optionalRankParam,
  publicationType: optionalPublicationTypeParam,
  researchAreaId: optionalTrimmedString
});

export const adminResearchAnalyticsQuerySchema = adminResearchAnalyticsBaseObject
  .strict()
  .superRefine(addYearRangeValidation);

export const adminAnalyticsExportQuerySchema = adminResearchAnalyticsBaseObject
  .extend({
    accountStatus: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.enum(["all", "ACTIVE", "INVITED", "INACTIVE"]).default("all")
    ),
    reportType: z.enum(ADMIN_ANALYTICS_EXPORT_TYPES)
  })
  .strict()
  .superRefine(addYearRangeValidation);

export type StaffAnalyticsQuery = z.infer<typeof staffAnalyticsQuerySchema>;
export type StaffAnalyticsExportQuery = z.infer<typeof staffAnalyticsExportQuerySchema>;
export type AdminStaffAnalyticsQuery = z.infer<typeof adminStaffAnalyticsQuerySchema>;
export type AdminResearchAnalyticsQuery = z.infer<typeof adminResearchAnalyticsQuerySchema>;
export type AdminAnalyticsExportQuery = z.infer<typeof adminAnalyticsExportQuerySchema>;
