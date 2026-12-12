import { z } from "zod";

export const adminResearchAreasQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  status: z.enum(["all", "active", "archived"]).default("all")
});

export const researchAreaIdParamSchema = z.object({
  id: z.string().uuid("Invalid research area identifier.")
});

export const publicationIdParamSchema = z.object({
  id: z.string().uuid("Invalid publication identifier.")
});

const aliasItemSchema = z
  .string()
  .trim()
  .min(2, "Each alias must be at least 2 characters.")
  .max(80, "Each alias must not exceed 80 characters.");

export const createResearchAreaBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Research area name must be at least 2 characters.")
      .max(120, "Research area name must not exceed 120 characters."),
    description: z
      .string()
      .trim()
      .min(15, "Provide a meaningful description (at least 15 characters) for classification.")
      .max(1000, "Description must not exceed 1000 characters."),
    aliases: z.array(aliasItemSchema).max(20, "At most 20 aliases are permitted.").default([])
  })
  .strict();

export const updateResearchAreaBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Research area name must be at least 2 characters.")
      .max(120, "Research area name must not exceed 120 characters.")
      .optional(),
    description: z
      .string()
      .trim()
      .min(15, "Description must be at least 15 characters.")
      .max(1000, "Description must not exceed 1000 characters.")
      .optional(),
    aliases: z.array(aliasItemSchema).max(20, "At most 20 aliases are permitted.").optional()
  })
  .strict()
  .refine(
    (data) =>
      data.name !== undefined || data.description !== undefined || data.aliases !== undefined,
    { message: "Provide at least one field to update." }
  );

export const updateResearchAreaStatusBodySchema = z
  .object({
    isActive: z.boolean()
  })
  .strict();

export const reviewClassificationBodySchema = z
  .object({
    runId: z.string().uuid("Invalid classification run identifier.").nullable().optional(),
    expectedReviewRevision: z.coerce.number().int().min(0).default(0),
    acceptedSuggestionIds: z.array(z.string().uuid()).max(20).default([]),
    rejectedSuggestionIds: z.array(z.string().uuid()).max(20).default([]),
    additionalAreaIds: z.array(z.string().uuid()).max(10).default([]),
    removeAreaIds: z.array(z.string().uuid()).max(20).default([]),
    acceptedKeywordIds: z.array(z.string().uuid()).max(25).default([]),
    rejectedKeywordIds: z.array(z.string().uuid()).max(25).default([]),
    reviewNote: z
      .string()
      .trim()
      .max(1000, "Review note must not exceed 1000 characters.")
      .nullable()
      .optional()
  })
  .strict();

export type AdminResearchAreasQuery = z.infer<typeof adminResearchAreasQuerySchema>;
export type CreateResearchAreaBody = z.infer<typeof createResearchAreaBodySchema>;
export type UpdateResearchAreaBody = z.infer<typeof updateResearchAreaBodySchema>;
export type UpdateResearchAreaStatusBody = z.infer<typeof updateResearchAreaStatusBodySchema>;
export type ReviewClassificationBody = z.infer<typeof reviewClassificationBodySchema>;
