import { z } from "zod";

export const BIOGRAPHY_MAX_LENGTH = 2000;
export const BIOGRAPHY_COMPLETENESS_MIN_LENGTH = 50;
export const MAX_RESEARCH_INTERESTS = 15;
export const PROFILE_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const PROFILE_PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";

export const QUALIFICATION_SUGGESTIONS = [
  "PhD",
  "MSc",
  "MEng",
  "MA",
  "MBA",
  "BSc",
  "BEng",
  "BA",
  "Diploma",
  "Professional Qualification"
] as const;

const ORCID_PATTERN = /^(\d{4})-(\d{4})-(\d{4})-(\d{3}[\dX])$/;
const ORCID_URL_PREFIX = /^https?:\/\/(?:www\.)?orcid\.org\//i;
const GOOGLE_SCHOLAR_HOST_PATTERN = /^scholar\.google(?:\.[a-z]{2,3}){1,2}$/i;
const GOOGLE_SCHOLAR_USER_PATTERN = /^[A-Za-z0-9_-]{4,64}$/;

export function isValidOrcidChecksum(orcid: string): boolean {
  const digits = orcid.replace(/-/g, "").toUpperCase();
  if (!/^\d{15}[\dX]$/.test(digits)) return false;

  let total = 0;
  for (let i = 0; i < 15; i += 1) {
    total = (total + Number(digits[i])) * 2;
  }
  const remainder = total % 11;
  const result = (12 - remainder) % 11;
  const expected = result === 10 ? "X" : String(result);
  return digits[15] === expected;
}

export function validateOrcidValue(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = trimmed.replace(ORCID_URL_PREFIX, "").replace(/\/+$/, "").toUpperCase();
  if (!ORCID_PATTERN.test(candidate)) {
    return "Enter a valid ORCID identifier (for example, 0000-0002-1825-0097) or ORCID profile URL.";
  }
  if (!isValidOrcidChecksum(candidate)) {
    return "ORCID identifier failed checksum verification. Please double-check the digits.";
  }
  return null;
}

export function validateGoogleScholarValue(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > 500) return "Google Scholar URL must be at most 500 characters.";
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return "Enter a valid HTTPS Google Scholar profile URL (for example, https://scholar.google.com/citations?user=...).";
  }
  if (parsed.protocol !== "https:") {
    return "Google Scholar profile URL must use HTTPS.";
  }
  if (parsed.username || parsed.password || parsed.port) {
    return "Google Scholar profile URL contains unsupported URL components.";
  }
  if (!GOOGLE_SCHOLAR_HOST_PATTERN.test(parsed.hostname.toLowerCase())) {
    return "URL must point to an official Google Scholar hostname (such as scholar.google.com).";
  }
  if (parsed.pathname.replace(/\/+$/, "") !== "/citations") {
    return "Google Scholar profile URL must point to a /citations profile page.";
  }
  const userParam = parsed.searchParams.get("user")?.trim() ?? "";
  if (!GOOGLE_SCHOLAR_USER_PATTERN.test(userParam)) {
    return "Google Scholar profile URL must include a valid user identifier (?user=...).";
  }
  return null;
}

export const biographyFormSchema = z.object({
  biography: z
    .string()
    .refine(
      (value) => value.trim().length <= BIOGRAPHY_MAX_LENGTH,
      `Biography must be at most ${BIOGRAPHY_MAX_LENGTH} characters.`
    )
});

export type BiographyFormValues = z.infer<typeof biographyFormSchema>;

export const professionalLinksFormSchema = z.object({
  orcid: z.string().superRefine((value, ctx) => {
    const error = validateOrcidValue(value);
    if (error) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: error });
    }
  }),
  googleScholarUrl: z.string().superRefine((value, ctx) => {
    const error = validateGoogleScholarValue(value);
    if (error) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: error });
    }
  })
});

export type ProfessionalLinksFormValues = z.infer<typeof professionalLinksFormSchema>;

export const qualificationFormSchema = z.object({
  degree: z
    .string()
    .trim()
    .min(1, "Qualification or degree is required.")
    .max(100, "Qualification or degree must be at most 100 characters."),
  fieldOfStudy: z
    .string()
    .trim()
    .min(1, "Field of study is required.")
    .max(150, "Field of study must be at most 150 characters."),
  institution: z
    .string()
    .trim()
    .min(1, "Awarding institution is required.")
    .max(200, "Awarding institution must be at most 200 characters."),
  year: z
    .string()
    .trim()
    .min(1, "Year obtained is required.")
    .refine((value) => /^\d{4}$/.test(value), "Enter a valid 4-digit year.")
    .refine((value) => Number(value) >= 1950, "Year obtained must be 1950 or later.")
    .refine(
      (value) => Number(value) <= new Date().getFullYear(),
      "Year obtained cannot be in the future."
    ),
  description: z
    .string()
    .trim()
    .max(500, "Description must be at most 500 characters.")
});

export type QualificationFormValues = z.infer<typeof qualificationFormSchema>;
