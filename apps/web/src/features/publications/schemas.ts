import { z } from "zod";
import { PUBLICATION_LIMITS, PUBLICATION_TYPES } from "./constants";
import type { PublicationAuthorDraft } from "./types";

const DOI_PATTERN = /^10\.\d{4,9}\/\S+$/i;

export function normalizeClientDoi(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .trim()
    .toLowerCase();
}

export const publicationFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(
      PUBLICATION_LIMITS.titleMin,
      `Publication title must be at least ${PUBLICATION_LIMITS.titleMin} characters.`
    )
    .max(
      PUBLICATION_LIMITS.titleMax,
      `Publication title must be at most ${PUBLICATION_LIMITS.titleMax} characters.`
    ),
  publicationType: z.enum(PUBLICATION_TYPES),
  publicationYear: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^\d{4}$/.test(value),
      "Enter a valid 4-digit publication year."
    )
    .refine(
      (value) => value === "" || Number(value) >= PUBLICATION_LIMITS.minYear,
      `Publication year must be ${PUBLICATION_LIMITS.minYear} or later.`
    )
    .refine(
      (value) => value === "" || Number(value) <= new Date().getFullYear(),
      "Publication year cannot be in the future."
    ),
  venue: z
    .string()
    .trim()
    .max(PUBLICATION_LIMITS.venueMax, `Venue must be at most ${PUBLICATION_LIMITS.venueMax} characters.`),
  abstract: z
    .string()
    .refine(
      (value) => value.trim().length <= PUBLICATION_LIMITS.abstractMax,
      `Abstract must be at most ${PUBLICATION_LIMITS.abstractMax} characters.`
    ),
  doi: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || DOI_PATTERN.test(normalizeClientDoi(value)),
      "Enter a valid DOI (for example, 10.1234/example.2026 or https://doi.org/10.1234/example.2026)."
    ),
  publicationUrl: z
    .string()
    .trim()
    .refine((value) => {
      if (value === "") return true;
      try {
        const parsed = new URL(value);
        return parsed.protocol === "https:" && !parsed.username && !parsed.password;
      } catch {
        return false;
      }
    }, "Enter a valid HTTPS publication URL.")
});

export type PublicationFormValues = z.infer<typeof publicationFormSchema>;

export function validateForSubmission(
  values: PublicationFormValues,
  authors: readonly PublicationAuthorDraft[],
  submitterStaffId: string | null
): Record<string, string> {
  const errors: Record<string, string> = {};
  const currentYear = new Date().getFullYear();

  if (values.title.trim().length < PUBLICATION_LIMITS.titleMin) {
    errors.title = `Publication title must be at least ${PUBLICATION_LIMITS.titleMin} characters.`;
  }

  if (values.publicationYear.trim() === "") {
    errors.publicationYear = "Publication year is required before submission.";
  } else {
    const y = Number(values.publicationYear.trim());
    if (!Number.isInteger(y) || y < PUBLICATION_LIMITS.minYear || y > currentYear) {
      errors.publicationYear = `Publication year must be between ${PUBLICATION_LIMITS.minYear} and ${currentYear}.`;
    }
  }

  if (values.venue.trim().length < 2) {
    errors.venue = "Publication venue is required before submission.";
  }

  if (values.abstract.trim().length < PUBLICATION_LIMITS.abstractSubmitMin) {
    errors.abstract = `Abstract must be at least ${PUBLICATION_LIMITS.abstractSubmitMin} characters before submission.`;
  }

  if (authors.length === 0) {
    errors.authors = "Add at least one author before submission.";
  } else if (
    submitterStaffId &&
    !authors.some((a) => a.kind === "INTERNAL" && a.academicStaffId === submitterStaffId)
  ) {
    errors.authors = "You must be included in the author list to submit this publication.";
  }

  return errors;
}

export const externalAuthorFormSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "External author full name is required.")
    .max(150, "Name must be at most 150 characters."),
  affiliation: z.string().trim().max(200, "Affiliation must be at most 200 characters.")
});

export type ExternalAuthorFormValues = z.infer<typeof externalAuthorFormSchema>;

export const verifyPublicationFormSchema = z.object({
  notes: z
    .string()
    .trim()
    .max(
      PUBLICATION_LIMITS.approvalNotesMax,
      `Approval notes must be at most ${PUBLICATION_LIMITS.approvalNotesMax} characters.`
    )
});

export type VerifyPublicationFormValues = z.infer<typeof verifyPublicationFormSchema>;

export const rejectPublicationFormSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(
      PUBLICATION_LIMITS.rejectionReasonMin,
      `Rejection reason must be at least ${PUBLICATION_LIMITS.rejectionReasonMin} characters.`
    )
    .max(
      PUBLICATION_LIMITS.rejectionReasonMax,
      `Rejection reason must be at most ${PUBLICATION_LIMITS.rejectionReasonMax} characters.`
    )
});

export type RejectPublicationFormValues = z.infer<typeof rejectPublicationFormSchema>;
