/**
 * Deterministic general bibliographic reference generator using only actual stored metadata.
 * Preserves stored author order and legitimate display names; never fabricates initials,
 * volume/issue numbers, page ranges, or claims formal APA/MLA/Chicago certification.
 */

export interface ReferenceMetadataInput {
  authors: ReadonlyArray<{ displayName: string; position: number }>;
  publicationYear: number | null;
  title: string;
  venue: string | null;
  doiUrl: string | null;
  publicationUrl: string | null;
}

function ensureTerminalPeriod(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

export function formatBibliographicReference(input: ReferenceMetadataInput): string {
  const orderedAuthors = [...input.authors]
    .sort((a, b) => a.position - b.position)
    .map((a) => a.displayName.trim())
    .filter(Boolean);

  const parts: string[] = [];

  if (orderedAuthors.length > 0) {
    parts.push(ensureTerminalPeriod(orderedAuthors.join(", ")));
  }

  if (typeof input.publicationYear === "number" && Number.isInteger(input.publicationYear)) {
    parts.push(`(${input.publicationYear}).`);
  }

  const cleanTitle = input.title.trim();
  if (cleanTitle) {
    parts.push(ensureTerminalPeriod(cleanTitle));
  }

  const cleanVenue = input.venue?.trim();
  if (cleanVenue) {
    parts.push(ensureTerminalPeriod(cleanVenue));
  }

  const cleanDoiUrl = input.doiUrl?.trim();
  const cleanPubUrl = input.publicationUrl?.trim();
  if (cleanDoiUrl) {
    parts.push(cleanDoiUrl);
  } else if (cleanPubUrl) {
    parts.push(cleanPubUrl);
  }

  return parts.join(" ");
}
