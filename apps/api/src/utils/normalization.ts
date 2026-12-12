export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeDoi(doi: string): string {
  return doi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .trim()
    .toLowerCase();
}

export function normalizeOrganizationName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export function normalizeOrganizationCode(code: string): string {
  return code.trim().toUpperCase();
}

export function normalizeOptionalDescription(description: string | null | undefined): string | null | undefined {
  if (description === undefined) return undefined;
  if (description === null) return null;
  const trimmed = description.trim();
  return trimmed.length > 0 ? trimmed : null;
}
