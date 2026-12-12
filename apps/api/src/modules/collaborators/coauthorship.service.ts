import { PublicationStatus, type PrismaClient } from "@prisma/client";

/**
 * Computes distinct shared VERIFIED publication counts between the recommendation subject
 * and every other internal academic staff member based strictly on valid PublicationAuthor
 * relationships.
 *
 * Integrity rules:
 * - Only status = VERIFIED publications count (DRAFT, PENDING, REJECTED excluded).
 * - Counts distinct Publication.id records (duplicate author rows cannot inflate counts).
 * - Requires BOTH subject and co-author to appear in PublicationAuthor.staffId
 *   (submission ownership alone without authorship does NOT establish co-authorship).
 * - External authors (staffId = null) and the subject themselves are excluded.
 */
export async function getVerifiedCoAuthorPublicationCounts(
  prisma: PrismaClient,
  subjectStaffId: string
): Promise<Map<string, number>> {
  const sharedRows = await prisma.publicationAuthor.findMany({
    where: {
      staffId: {
        not: null,
        notIn: [subjectStaffId]
      },
      publication: {
        status: PublicationStatus.VERIFIED,
        authors: {
          some: {
            staffId: subjectStaffId
          }
        }
      }
    },
    select: {
      staffId: true,
      publicationId: true
    }
  });

  const pubsByCoAuthor = new Map<string, Set<string>>();
  for (const row of sharedRows) {
    if (!row.staffId || row.staffId === subjectStaffId) continue;
    let set = pubsByCoAuthor.get(row.staffId);
    if (!set) {
      set = new Set<string>();
      pubsByCoAuthor.set(row.staffId, set);
    }
    set.add(row.publicationId);
  }

  const counts = new Map<string, number>();
  for (const [coAuthorId, pubIds] of pubsByCoAuthor.entries()) {
    counts.set(coAuthorId, pubIds.size);
  }
  return counts;
}
