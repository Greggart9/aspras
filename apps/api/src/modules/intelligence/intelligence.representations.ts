import { createHash } from "node:crypto";
import {
  INTELLIGENCE_PREPROCESSING_VERSION,
  INTELLIGENCE_REPRESENTATION_VERSION,
  STAFF_RESEARCH_EXPERTISE_WEIGHTS
} from "./intelligence.constants";
import type {
  AcademicProfileEmbeddingSource,
  PublicationEmbeddingSource,
  SerializedRepresentation
} from "./intelligence.types";

function stripControlCharacters(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (
      (code <= 0x08) ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f) ||
      (code >= 0x7f && code <= 0x9f)
    ) {
      out += " ";
    } else {
      out += input[i]!;
    }
  }
  return out;
}

function normalizeFieldText(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = stripControlCharacters(
    value.normalize("NFKC").replace(/[\u200b-\u200d\ufeff]/g, "")
  )
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

function normalizeUniqueList(values: readonly string[]): string[] {
  const seen = new Map<string, string>();
  for (const raw of values) {
    const cleaned = normalizeFieldText(raw);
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

export function sha256Canonical(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload), "utf8").digest("hex");
}

/**
 * Builds the deterministic, privacy-safe ACADEMIC_PROFILE representation from
 * approved public academic staff information. Excludes personal names, emails,
 * office locations, staff codes, photos, passwords, and unverified publications.
 */
export function buildAcademicProfileRepresentation(
  source: AcademicProfileEmbeddingSource
): SerializedRepresentation {
  const specializations = normalizeUniqueList(source.specializations);
  const biography = normalizeFieldText(source.biography);
  const teachingInterests = normalizeUniqueList(source.teachingInterests);

  const qualifications = [...source.qualifications]
    .map((q) => ({
      degree: normalizeFieldText(q.degree) ?? "",
      fieldOfStudy: normalizeFieldText(q.fieldOfStudy) ?? "",
      institution: normalizeFieldText(q.institution) ?? "",
      year: q.year,
      description: normalizeFieldText(q.description)
    }))
    .filter((q) => q.degree && q.fieldOfStudy)
    .sort(
      (a, b) =>
        b.year - a.year ||
        a.degree.localeCompare(b.degree, "en", { sensitivity: "base" }) ||
        a.fieldOfStudy.localeCompare(b.fieldOfStudy, "en", { sensitivity: "base" }) ||
        a.institution.localeCompare(b.institution, "en", { sensitivity: "base" })
    );

  const courses = [...source.coursesTaught]
    .map((c) => ({
      title: normalizeFieldText(c.title) ?? "",
      code: normalizeFieldText(c.code),
      level: normalizeFieldText(c.level),
      description: normalizeFieldText(c.description)
    }))
    .filter((c) => c.title)
    .sort(
      (a, b) =>
        a.title.localeCompare(b.title, "en", { sensitivity: "base" }) ||
        (a.code ?? "").localeCompare(b.code ?? "", "en", { sensitivity: "base" })
    );

  const experiences = [...source.experiences]
    .map((e) => ({
      role: normalizeFieldText(e.role) ?? "",
      institution: normalizeFieldText(e.institution) ?? "",
      category: e.category,
      startYear: e.startYear,
      endYear: e.endYear,
      isCurrent: e.isCurrent,
      description: normalizeFieldText(e.description)
    }))
    .filter((e) => e.role)
    .sort(
      (a, b) =>
        Number(b.isCurrent) - Number(a.isCurrent) ||
        b.startYear - a.startYear ||
        a.role.localeCompare(b.role, "en", { sensitivity: "base" }) ||
        a.institution.localeCompare(b.institution, "en", { sensitivity: "base" })
    );

  const achievements = [...source.achievements]
    .map((a) => ({
      title: normalizeFieldText(a.title) ?? "",
      issuer: normalizeFieldText(a.issuer) ?? "",
      category: a.category,
      year: a.year,
      description: normalizeFieldText(a.description)
    }))
    .filter((a) => a.title)
    .sort(
      (a, b) =>
        (b.year ?? 0) - (a.year ?? 0) ||
        a.title.localeCompare(b.title, "en", { sensitivity: "base" }) ||
        a.issuer.localeCompare(b.issuer, "en", { sensitivity: "base" })
    );

  const researchInterests = [...source.declaredResearchInterests]
    .map((r) => ({
      slug: r.slug,
      name: normalizeFieldText(r.name) ?? ""
    }))
    .filter((r) => r.name)
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

  const sections: string[] = [];

  if (specializations.length > 0) {
    sections.push(`Academic specialization: ${specializations.join(", ")}.`);
  }
  if (biography) {
    sections.push(`Biography: ${biography}`);
  }
  if (qualifications.length > 0) {
    const formatted = qualifications.map((q) => {
      const parts = [`${q.degree} in ${q.fieldOfStudy}`];
      if (q.description) parts.push(`(${q.description})`);
      return parts.join(" ");
    });
    sections.push(`Qualifications: ${formatted.join("; ")}.`);
  }
  if (teachingInterests.length > 0) {
    sections.push(`Teaching interests: ${teachingInterests.join(", ")}.`);
  }
  if (courses.length > 0) {
    const formatted = courses.map((c) => (c.description ? `${c.title}: ${c.description}` : c.title));
    sections.push(`Courses taught: ${formatted.join("; ")}.`);
  }
  if (experiences.length > 0) {
    const formatted = experiences.map((e) => {
      const base = e.institution ? `${e.role} at ${e.institution}` : e.role;
      return e.description ? `${base} (${e.description})` : base;
    });
    sections.push(`Academic and professional experience: ${formatted.join("; ")}.`);
  }
  if (achievements.length > 0) {
    const formatted = achievements.map((a) => (a.description ? `${a.title}: ${a.description}` : a.title));
    sections.push(`Professional achievements: ${formatted.join("; ")}.`);
  }
  if (researchInterests.length > 0) {
    sections.push(`Declared research interests: ${researchInterests.map((r) => r.name).join(", ")}.`);
  }

  const text = sections.join("\n");
  const sufficient = sections.length > 0 && text.length >= 15;

  const canonical = {
    type: "ACADEMIC_PROFILE",
    representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
    preprocessingVersion: INTELLIGENCE_PREPROCESSING_VERSION,
    specializations,
    biography,
    qualifications,
    teachingInterests,
    courses,
    experiences,
    achievements,
    researchInterests: researchInterests.map((r) => r.name)
  };

  return {
    sufficient,
    text,
    contextPrefix:
      specializations.length > 0 ? `Academic specialization: ${specializations.join(", ")}.` : null,
    contentHash: sha256Canonical(canonical),
    representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
    preprocessingVersion: INTELLIGENCE_PREPROCESSING_VERSION,
    evidenceMetadata: {
      sourceKind: "ACADEMIC_PROFILE",
      hasSpecializations: specializations.length > 0,
      hasBiography: Boolean(biography),
      qualificationCount: qualifications.length,
      hasTeachingInterests: teachingInterests.length > 0,
      courseCount: courses.length,
      experienceCount: experiences.length,
      achievementCount: achievements.length,
      declaredResearchInterestCount: researchInterests.length
    }
  };
}

/**
 * Builds the deterministic PUBLICATION representation for VERIFIED publications.
 */
export function buildPublicationRepresentation(
  source: PublicationEmbeddingSource
): SerializedRepresentation {
  const title = normalizeFieldText(source.title);
  const abstract = normalizeFieldText(source.abstract);
  const keywords = normalizeUniqueList(source.keywords);

  const sections: string[] = [];
  if (title) {
    sections.push(`Title: ${title}`);
  }
  if (abstract) {
    sections.push(`Abstract: ${abstract}`);
  }
  if (keywords.length > 0) {
    sections.push(`Author-provided keywords: ${keywords.join(", ")}.`);
  }

  const text = sections.join("\n");
  const sufficient = Boolean(title && abstract);

  const canonical = {
    type: "PUBLICATION",
    representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
    preprocessingVersion: INTELLIGENCE_PREPROCESSING_VERSION,
    title,
    abstract,
    keywords
  };

  return {
    sufficient,
    text,
    contextPrefix: title ? `Title: ${title}` : null,
    contentHash: sha256Canonical(canonical),
    representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
    preprocessingVersion: INTELLIGENCE_PREPROCESSING_VERSION,
    evidenceMetadata: {
      sourceKind: "VERIFIED_PUBLICATION",
      hasAbstract: Boolean(abstract),
      keywordCount: keywords.length
    }
  };
}

/**
 * Builds the deterministic representation of declared StaffResearchInterest records.
 * Clearly distinguishable from verified publication-derived evidence.
 */
export function buildDeclaredResearchInterestsRepresentation(
  interests: Array<{ areaId: string; name: string; slug: string; description: string | null }>
): SerializedRepresentation {
  const sorted = [...interests]
    .map((item) => ({
      areaId: item.areaId,
      slug: item.slug,
      name: normalizeFieldText(item.name) ?? "",
      description: normalizeFieldText(item.description)
    }))
    .filter((item) => item.name)
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

  const text =
    sorted.length > 0
      ? `Declared research interests: ${sorted
          .map((item) => (item.description ? `${item.name} (${item.description})` : item.name))
          .join("; ")}.`
      : "";

  const canonical = {
    type: "DECLARED_RESEARCH_INTERESTS",
    representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
    preprocessingVersion: INTELLIGENCE_PREPROCESSING_VERSION,
    interests: sorted.map((item) => ({
      slug: item.slug,
      name: item.name,
      description: item.description
    }))
  };

  return {
    sufficient: sorted.length > 0,
    text,
    contextPrefix: null,
    contentHash: sha256Canonical(canonical),
    representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
    preprocessingVersion: INTELLIGENCE_PREPROCESSING_VERSION,
    evidenceMetadata: {
      sourceKind: "DECLARED_RESEARCH_INTERESTS",
      declaredInterestCount: sorted.length,
      areaSlugs: sorted.map((item) => item.slug)
    }
  };
}

export function computeStaffResearchExpertiseContentHash(params: {
  model: string;
  modelRevision: string;
  verifiedPublicationInputs: Array<{ publicationId: string; contentHash: string }>;
  declaredInterestsHash: string | null;
}): string {
  const sortedPubs = [...params.verifiedPublicationInputs].sort((a, b) =>
    a.publicationId.localeCompare(b.publicationId)
  );
  return sha256Canonical({
    type: "STAFF_RESEARCH_EXPERTISE",
    representationVersion: INTELLIGENCE_REPRESENTATION_VERSION,
    preprocessingVersion: INTELLIGENCE_PREPROCESSING_VERSION,
    model: params.model,
    modelRevision: params.modelRevision,
    weights: STAFF_RESEARCH_EXPERTISE_WEIGHTS,
    verifiedPublicationInputs: sortedPubs,
    declaredInterestsHash: params.declaredInterestsHash
  });
}
