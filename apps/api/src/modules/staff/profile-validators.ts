const ORCID_CANONICAL_PATTERN = /^(\d{4})-(\d{4})-(\d{4})-(\d{3}[\dX])$/;
const ORCID_URL_PREFIX = /^https?:\/\/(?:www\.)?orcid\.org\//i;
const GOOGLE_SCHOLAR_HOST_PATTERN = /^scholar\.google(?:\.[a-z]{2,3}){1,2}$/i;
const GOOGLE_SCHOLAR_USER_PATTERN = /^[A-Za-z0-9_-]{4,64}$/;
function hasDisallowedControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if ((code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export const BIOGRAPHY_MAX_LENGTH = 2000;
export const BIOGRAPHY_COMPLETENESS_MIN_LENGTH = 50;
export const MAX_MANUAL_RESEARCH_INTERESTS = 15;

export function isValidOrcidChecksum(orcid: string): boolean {
  const digits = orcid.replace(/-/g, "").toUpperCase();
  if (!/^\d{15}[\dX]$/.test(digits)) {
    return false;
  }

  let total = 0;
  for (let i = 0; i < 15; i += 1) {
    const digit = Number(digits[i]);
    total = (total + digit) * 2;
  }
  const remainder = total % 11;
  const result = (12 - remainder) % 11;
  const expected = result === 10 ? "X" : String(result);
  return digits[15] === expected;
}

export function normalizeAndValidateOrcid(
  raw: string
): { ok: true; value: string } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, message: "ORCID identifier cannot be empty." };
  }

  let candidate = trimmed;
  if (ORCID_URL_PREFIX.test(candidate)) {
    candidate = candidate.replace(ORCID_URL_PREFIX, "").replace(/\/+$/, "");
  }

  const upper = candidate.toUpperCase();
  if (!ORCID_CANONICAL_PATTERN.test(upper)) {
    return {
      ok: false,
      message: "Enter a valid ORCID identifier (for example, 0000-0002-1825-0097) or ORCID profile URL."
    };
  }

  if (!isValidOrcidChecksum(upper)) {
    return {
      ok: false,
      message: "ORCID identifier failed checksum verification. Please double-check the digits."
    };
  }

  return { ok: true, value: upper };
}

export function formatOrcidUrl(orcid: string | null | undefined): string | null {
  if (!orcid) return null;
  const checked = normalizeAndValidateOrcid(orcid);
  return checked.ok ? `https://orcid.org/${checked.value}` : null;
}

export function normalizeAndValidateGoogleScholarUrl(
  raw: string
): { ok: true; value: string } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, message: "Google Scholar URL cannot be empty." };
  }

  if (trimmed.length > 500) {
    return { ok: false, message: "Google Scholar URL must be at most 500 characters." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      message: "Enter a valid HTTPS Google Scholar profile URL (for example, https://scholar.google.com/citations?user=...)."
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      message: "Google Scholar profile URL must use HTTPS."
    };
  }

  if (parsed.username || parsed.password || parsed.port) {
    return {
      ok: false,
      message: "Google Scholar profile URL contains unsupported URL components."
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!GOOGLE_SCHOLAR_HOST_PATTERN.test(host)) {
    return {
      ok: false,
      message: "URL must point to an official Google Scholar hostname (such as scholar.google.com)."
    };
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, "");
  if (normalizedPath !== "/citations") {
    return {
      ok: false,
      message: "Google Scholar profile URL must point to a /citations profile page."
    };
  }

  const userParam = parsed.searchParams.get("user")?.trim() ?? "";
  if (!GOOGLE_SCHOLAR_USER_PATTERN.test(userParam)) {
    return {
      ok: false,
      message: "Google Scholar profile URL must include a valid user identifier (?user=...)."
    };
  }

  return {
    ok: true,
    value: `https://${host}/citations?user=${encodeURIComponent(userParam)}`
  };
}

export function normalizeAndValidateBiography(
  raw: string
): { ok: true; value: string | null } | { ok: false; message: string } {
  if (hasDisallowedControlChars(raw)) {
    return {
      ok: false,
      message: "Biography contains unsupported control characters."
    };
  }

  const normalized = raw.replace(/\r\n?/g, "\n").trim();
  if (normalized.length === 0) {
    return { ok: true, value: null };
  }

  if (normalized.length > BIOGRAPHY_MAX_LENGTH) {
    return {
      ok: false,
      message: `Biography must be at most ${BIOGRAPHY_MAX_LENGTH} characters.`
    };
  }

  return { ok: true, value: normalized };
}
