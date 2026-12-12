import {
  INTELLIGENCE_PREPROCESSING_VERSION,
  INTELLIGENCE_REPRESENTATION_VERSION
} from "./intelligence.constants";
import { sha256Canonical } from "./intelligence.representations";
import type { SerializedRepresentation } from "./intelligence.types";

export interface ResearchAreaEmbeddingSource {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  aliases: string[];
}

function cleanText(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.normalize("NFKC").replace(/\s+/g, " ").trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeAliases(aliases: readonly string[]): string[] {
  const seen = new Map<string, string>();
  for (const raw of aliases) {
    const cleaned = cleanText(raw);
    if (!cleaned) continue;
    const key = cleaned.toLocaleLowerCase("en");
    if (!seen.has(key)) {
      seen.set(key, cleaned);
    }
  }
  return Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, "en", { sensitivity: "base" })
  );
}

export function slugifyResearchAreaName(name: string): string {
  return name
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Deterministic semantic representation for an active classifiable ResearchArea.
 * Requires a meaningful description (>= 15 chars) so bare labels do not degrade
 * multi-label classification accuracy.
 */
export function buildResearchAreaRepresentation(
  area: ResearchAreaEmbeddingSource
): SerializedRepresentation {
  const name = cleanText(area.name);
  const description = cleanText(area.description);
  const aliases = normalizeAliases(area.aliases);

  const sections: string[] = [];
  if (name) {
    sections.push(`Research area: ${name}.`);
  }
  if (description) {
    sections.push(`Description: ${description}`);
  }
  if (aliases.length > 0) {
    sections.push(`Related topics: ${aliases.join(", ")}.`);
  }

  const text = sections.join("\n");
  const sufficient = Boolean(name && description && description.length >= 15);

  const contentHash = sha256Canonical({
    type: "RESEARCH_AREA",
    representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
    preprocessingVersion: INTELLIGENCE_PREPROCESSING_VERSION,
    name,
    description,
    aliases
  });

  return {
    sufficient,
    text,
    contextPrefix: null,
    contentHash,
    representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
    preprocessingVersion: INTELLIGENCE_PREPROCESSING_VERSION,
    evidenceMetadata: {
      sourceKind: "RESEARCH_AREA",
      aliasCount: aliases.length
    }
  };
}

/**
 * Deterministic taxonomy version fingerprint derived from all active
 * classifiable ResearchArea records (ID + canonical contentHash).
 */
export function computeTaxonomyVersion(
  activeAreas: ReadonlyArray<ResearchAreaEmbeddingSource>
): string {
  const entries = activeAreas
    .map((area) => {
      const rep = buildResearchAreaRepresentation(area);
      return {
        id: area.id,
        sufficient: rep.sufficient,
        contentHash: rep.contentHash
      };
    })
    .filter((entry) => entry.sufficient)
    .sort((a, b) => a.id.localeCompare(b.id));

  const digest = sha256Canonical({
    version: "taxonomy-v1",
    representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
    areas: entries.map((e) => ({ id: e.id, hash: e.contentHash }))
  });
  return `tax-${digest.slice(0, 16)}`;
}
