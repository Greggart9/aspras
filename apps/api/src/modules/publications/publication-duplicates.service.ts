import { PublicationStatus } from "@prisma/client";
import { normalizeTitleForDuplicateMatch, validateAndNormalizeDoi } from "./publication.constants";
import type {
  DuplicateCandidateRecord,
  DuplicateCheckResultDto,
  PotentialDuplicateDto,
  PublicationRepository
} from "./publication.types";

export function evaluateDuplicateCandidates(input: {
  title?: string | null;
  publicationYear?: number | null;
  doi?: string | null;
  candidates: readonly DuplicateCandidateRecord[];
  viewerRole: "STAFF" | "ADMIN";
  viewerStaffId?: string;
}): DuplicateCheckResultDto {
  const normalizedTitle = input.title ? normalizeTitleForDuplicateMatch(input.title) : "";
  const normalizedDoi = input.doi ? input.doi.trim().toLowerCase() : null;

  const potentialDuplicates: PotentialDuplicateDto[] = [];
  let hasDoiConflict = false;

  for (const candidate of input.candidates) {
    const isDoiMatch =
      Boolean(normalizedDoi) &&
      Boolean(candidate.doi) &&
      candidate.doi!.toLowerCase() === normalizedDoi;

    const candidateTitle = normalizeTitleForDuplicateMatch(candidate.title);
    const isTitleYearMatch =
      !isDoiMatch &&
      normalizedTitle.length >= 5 &&
      candidateTitle === normalizedTitle &&
      input.publicationYear != null &&
      candidate.year === input.publicationYear;

    if (!isDoiMatch && !isTitleYearMatch) {
      continue;
    }

    if (isDoiMatch) {
      hasDoiConflict = true;
    }

    const canRevealDetails =
      input.viewerRole === "ADMIN"
        ? candidate.status !== PublicationStatus.DRAFT
        : candidate.status === PublicationStatus.VERIFIED ||
          (input.viewerStaffId !== undefined && candidate.submittedById === input.viewerStaffId);

    if (isTitleYearMatch && !canRevealDetails) {
      // Never leak existence or metadata of another staff member's private draft/rejected submission
      continue;
    }

    potentialDuplicates.push({
      matchKind: isDoiMatch ? "DOI" : "TITLE_YEAR",
      publicationId: canRevealDetails ? candidate.id : null,
      title: canRevealDetails ? candidate.title : null,
      publicationYear: canRevealDetails ? candidate.year : null,
      venue: canRevealDetails ? candidate.venue : null,
      status: canRevealDetails ? candidate.status : null,
      message: isDoiMatch
        ? canRevealDetails
          ? "A publication with this DOI already exists."
          : "A publication with this DOI is already registered in the system."
        : "A publication with a matching title and publication year exists. Verify whether this is the same work before continuing."
    });
  }

  return {
    hasDoiConflict,
    potentialDuplicates
  };
}

export async function checkPublicationDuplicates(
  repo: PublicationRepository,
  input: {
    title?: string | null;
    publicationYear?: number | null;
    doi?: string | null;
    excludePublicationId?: string;
    viewerRole: "STAFF" | "ADMIN";
    viewerStaffId?: string;
  }
): Promise<DuplicateCheckResultDto> {
  let normalizedDoi: string | null = null;
  if (input.doi && input.doi.trim()) {
    const checked = validateAndNormalizeDoi(input.doi);
    if (checked.ok) {
      normalizedDoi = checked.value;
    }
  }

  const normalizedTitle = normalizeTitleForDuplicateMatch(input.title ?? "");
  if (!normalizedDoi && (normalizedTitle.length < 5 || input.publicationYear == null)) {
    return { hasDoiConflict: false, potentialDuplicates: [] };
  }

  const candidates = await repo.findDuplicateCandidates({
    doi: normalizedDoi,
    normalizedTitle,
    publicationYear: input.publicationYear ?? null,
    excludePublicationId: input.excludePublicationId,
    viewerRole: input.viewerRole,
    viewerStaffId: input.viewerStaffId
  });

  return evaluateDuplicateCandidates({
    title: input.title,
    publicationYear: input.publicationYear,
    doi: normalizedDoi,
    candidates,
    viewerRole: input.viewerRole,
    viewerStaffId: input.viewerStaffId
  });
}
