import { z } from "zod";
import type { PaginationMeta } from "../types/api";

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

const strictPositiveInt = (fieldName: string, max?: number) =>
  z.preprocess(
    (value) => {
      if (value === undefined || value === "") return undefined;
      if (typeof value === "number") return value;
      if (typeof value === "string" && /^\d+$/.test(value.trim())) {
        return Number(value.trim());
      }
      return value;
    },
    max !== undefined
      ? z
          .number({ error: (issue) => issue.input === undefined ? undefined : `${fieldName} must be a positive integer` })
          .int(`${fieldName} must be an integer`)
          .min(1, `${fieldName} must be at least 1`)
          .max(max, `${fieldName} must be at most ${max}`)
      : z
          .number({ error: (issue) => issue.input === undefined ? undefined : `${fieldName} must be a positive integer` })
          .int(`${fieldName} must be an integer`)
          .min(1, `${fieldName} must be at least 1`)
  );

export const paginationQuerySchema = z.object({
  page: strictPositiveInt("page").default(DEFAULT_PAGE),
  limit: strictPositiveInt("limit", MAX_LIMIT).default(DEFAULT_LIMIT)
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const searchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(200, "Search query must be at most 200 characters")
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined))
});

export function createSortSchema<const TFields extends readonly [string, ...string[]]>(
  allowedFields: TFields,
  defaultField: TFields[number] = allowedFields[0],
  defaultOrder: "asc" | "desc" = "desc"
) {
  return z.object({
    sortBy: z.enum(allowedFields).default(defaultField),
    sortOrder: z.enum(["asc", "desc"]).default(defaultOrder)
  });
}

export interface PaginationCalculation {
  skip: number;
  take: number;
  meta: PaginationMeta;
}

export function calculatePagination(
  page: number,
  limit: number,
  total: number
): PaginationCalculation {
  const safePage = Math.max(1, Math.trunc(page));
  const safeLimit = Math.min(MAX_LIMIT, Math.max(1, Math.trunc(limit)));
  const safeTotal = Math.max(0, Math.trunc(total));
  const totalPages = safeTotal === 0 ? 0 : Math.ceil(safeTotal / safeLimit);

  return {
    skip: (safePage - 1) * safeLimit,
    take: safeLimit,
    meta: {
      page: safePage,
      limit: safeLimit,
      total: safeTotal,
      totalPages
    }
  };
}
