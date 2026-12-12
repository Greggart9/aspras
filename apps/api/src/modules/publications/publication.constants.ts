import { PublicationStatus, PublicationType } from "@prisma/client";
import { normalizeDoi } from "../../utils/normalization";

export const PUBLICATION_TYPES = [
  PublicationType.JOURNAL_ARTICLE,
  PublicationType.CONFERENCE_PAPER,
  PublicationType.BOOK,
  PublicationType.BOOK_CHAPTER,
  PublicationType.OTHER
] as const;

export const PUBLICATION_STATUSES = [
  PublicationStatus.DRAFT,
  PublicationStatus.PENDING,
  PublicationStatus.VERIFIED,
  PublicationStatus.REJECTED
] as const;

export const PUBLICATION_LIMITS = {
  titleMin: 5,
  titleMax: 500,
  abstractSubmitMin: 50,
  abstractMax: 10_000,
  venueMax: 300,
  doiMax: 255,
  urlMax: 1000,
  maxKeywords: 10,
  keywordMax: 100,
  maxAuthors: 50,
  authorNameMax: 150,
  authorAffiliationMax: 200,
  minYear: 1900,
  rejectionReasonMin: 10,
  rejectionReasonMax: 2000,
  approvalNotesMax: 1000
} as const;

// Conservative DOI syntax: directory indicator 10.<registrant >=4 digits>/<non-whitespace suffix>
const DOI_SYNTAX_PATTERN = /^10\.\d{4,9}\/\S+$/i;

export function hasDisallowedTextControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if ((code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function normalizeSingleLine(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function normalizeTitleForDuplicateMatch(title: string): string {
  return title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function validateAndNormalizeDoi(
  raw: string
): { ok: true; value: string } | { ok: false; message: string } {
  const normalized = normalizeDoi(raw);
  if (!normalized) {
    return { ok: false, message: "DOI cannot be empty." };
  }
  if (normalized.length > PUBLICATION_LIMITS.doiMax) {
    return {
      ok: false,
      message: `DOI must be at most ${PUBLICATION_LIMITS.doiMax} characters.`
    };
  }
  if (!DOI_SYNTAX_PATTERN.test(normalized)) {
    return {
      ok: false,
      message: "Enter a valid DOI (for example, 10.1234/example.2026 or https://doi.org/10.1234/example.2026)."
    };
  }
  return { ok: true, value: normalized };
}

export function formatDoiUrl(doi: string | null | undefined): string | null {
  if (!doi) return null;
  return `https://doi.org/${encodeURI(doi)}`;
}

export function validateAndNormalizePublicationUrl(
  raw: string
): { ok: true; value: string } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, message: "Publication URL cannot be empty." };
  }
  if (trimmed.length > PUBLICATION_LIMITS.urlMax) {
    return {
      ok: false,
      message: `Publication URL must be at most ${PUBLICATION_LIMITS.urlMax} characters.`
    };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, message: "Enter a valid HTTPS publication URL." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, message: "Publication URL must use the HTTPS protocol." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, message: "Publication URL must not include embedded credentials." };
  }
  return { ok: true, value: parsed.toString() };
}

export function normalizePublicationKeywords(
  keywords: readonly string[]
): { ok: true; value: string[] } | { ok: false; message: string } {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const item of keywords) {
    if (hasDisallowedTextControlChars(item)) {
      return { ok: false, message: "Keywords contain unsupported control characters." };
    }
    const clean = normalizeSingleLine(item);
    if (!clean) continue;
    if (clean.length > PUBLICATION_LIMITS.keywordMax) {
      return {
        ok: false,
        message: `Each keyword must be at most ${PUBLICATION_LIMITS.keywordMax} characters.`
      };
    }
    const dedupKey = clean.toLowerCase();
    if (!seen.has(dedupKey)) {
      seen.add(dedupKey);
      normalized.push(clean);
    }
  }

  if (normalized.length > PUBLICATION_LIMITS.maxKeywords) {
    return {
      ok: false,
      message: `Provide at most ${PUBLICATION_LIMITS.maxKeywords} keywords.`
    };
  }

  return { ok: true, value: normalized };
}
