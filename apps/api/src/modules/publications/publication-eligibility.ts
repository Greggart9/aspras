import { PublicationStatus, type Prisma } from "@prisma/client";

/**
 * Reusable Prisma filter for publications eligible to appear in:
 * - Public publication directory (Phase 12)
 * - Official institutional research statistics and analytics (Phase 17)
 * - Publication-derived research embeddings, semantic search, and collaborator inputs (Phases 13–16)
 */
export const VERIFIED_PUBLICATION_WHERE: Prisma.PublicationWhereInput = {
  status: PublicationStatus.VERIFIED
};

export function isPublicationOfficiallyEligible(status: PublicationStatus): boolean {
  return status === PublicationStatus.VERIFIED;
}

/**
 * Counts unique verified institutional publications without double-counting co-authored rows.
 */
export function countUniqueEligiblePublications(
  publications: ReadonlyArray<{ id: string; status: PublicationStatus }>
): number {
  const uniqueIds = new Set<string>();
  for (const publication of publications) {
    if (isPublicationOfficiallyEligible(publication.status)) {
      uniqueIds.add(publication.id);
    }
  }
  return uniqueIds.size;
}

/**
 * Determines whether a staff member holds verified internal authorship attribution on a publication.
 * Independent of profile visibility or current account status so historical contributions stay intact.
 */
export function isStaffCreditedOnVerifiedPublication(
  publication: {
    status: PublicationStatus;
    authors: ReadonlyArray<{ staffId: string | null }>;
  },
  staffId: string
): boolean {
  if (!isPublicationOfficiallyEligible(publication.status)) {
    return false;
  }
  return publication.authors.some((author) => author.staffId === staffId);
}
