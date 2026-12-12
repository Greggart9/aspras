import { Prisma, PublicationStatus, type PrismaClient } from "@prisma/client";
import {
  PUBLIC_ACADEMIC_STAFF_WHERE,
  PUBLIC_CONFIRMED_MANUAL_INTEREST_WHERE,
  PUBLIC_HOMEPAGE_LIMITS
} from "../public/public-eligibility";
import type { PublicRepository } from "../public/public.types";
import { getVerifiedCoAuthorPublicationCounts } from "./coauthorship.service";
import type {
  CollaboratorCandidateHydrationRow,
  CollaboratorRepository,
  CollaboratorStructuredFilterParams,
  CollaboratorSubjectRecord
} from "./collaborators.types";

const candidateHydrationSelect = Prisma.validator<Prisma.AcademicStaffSelect>()({
  id: true,
  academicTitle: true,
  firstName: true,
  middleName: true,
  lastName: true,
  academicRank: true,
  photoUrl: true,
  specializations: true,
  teachingInterests: true,
  department: {
    select: {
      id: true,
      name: true,
      code: true,
      faculty: {
        select: {
          id: true,
          name: true,
          code: true
        }
      }
    }
  },
  qualifications: {
    select: {
      degree: true,
      fieldOfStudy: true,
      institution: true,
      year: true
    },
    orderBy: [{ year: "desc" }, { createdAt: "desc" }],
    take: PUBLIC_HOMEPAGE_LIMITS.qualificationsPerCard
  },
  interests: {
    where: PUBLIC_CONFIRMED_MANUAL_INTEREST_WHERE,
    select: {
      area: {
        select: {
          id: true,
          name: true,
          slug: true
        }
      }
    }
  },
  authorships: {
    where: {
      publication: {
        status: PublicationStatus.VERIFIED
      }
    },
    select: {
      publicationId: true,
      publication: {
        select: {
          researchAreas: {
            where: {
              isConfirmed: true,
              area: { isActive: true }
            },
            select: {
              area: {
                select: {
                  id: true,
                  name: true,
                  slug: true
                }
              }
            }
          }
        }
      }
    }
  }
});

export function createPrismaCollaboratorRepository(
  prisma: PrismaClient,
  publicRepo: PublicRepository
): CollaboratorRepository {
  return {
    async findSubjectByUserId(userId: string): Promise<CollaboratorSubjectRecord | null> {
      const staff = await prisma.academicStaff.findUnique({
        where: { userId },
        select: {
          id: true,
          userId: true,
          isProfilePublic: true,
          biography: true,
          specializations: true,
          teachingInterests: true,
          department: {
            select: {
              id: true,
              name: true,
              faculty: {
                select: {
                  id: true,
                  name: true
                }
              }
            }
          },
          interests: {
            where: PUBLIC_CONFIRMED_MANUAL_INTEREST_WHERE,
            select: {
              area: {
                select: {
                  id: true,
                  name: true,
                  slug: true
                }
              }
            }
          },
          authorships: {
            where: {
              publication: {
                status: PublicationStatus.VERIFIED
              }
            },
            select: {
              publicationId: true,
              publication: {
                select: {
                  researchAreas: {
                    where: {
                      isConfirmed: true,
                      area: { isActive: true }
                    },
                    select: {
                      area: {
                        select: {
                          id: true,
                          name: true,
                          slug: true
                        }
                      }
                    }
                  }
                }
              }
            }
          },
          _count: {
            select: {
              qualifications: true,
              coursesTaught: true,
              experiences: true
            }
          }
        }
      });

      if (!staff) return null;

      const distinctVerifiedPubIds = new Set<string>();
      const confirmedAreaMap = new Map<string, { id: string; name: string; slug: string }>();

      for (const auth of staff.authorships) {
        distinctVerifiedPubIds.add(auth.publicationId);
        for (const pra of auth.publication.researchAreas) {
          if (!confirmedAreaMap.has(pra.area.id)) {
            confirmedAreaMap.set(pra.area.id, pra.area);
          }
        }
      }

      const declaredInterests = staff.interests
        .map((entry) => entry.area)
        .sort((a, b) => a.name.localeCompare(b.name));

      const confirmedResearchAreas = Array.from(confirmedAreaMap.values()).sort((a, b) =>
        a.name.localeCompare(b.name)
      );

      return {
        id: staff.id,
        userId: staff.userId,
        departmentId: staff.department.id,
        departmentName: staff.department.name,
        facultyId: staff.department.faculty.id,
        facultyName: staff.department.faculty.name,
        isProfilePublic: staff.isProfilePublic,
        biography: staff.biography,
        specializations: staff.specializations,
        teachingInterests: staff.teachingInterests,
        qualificationCount: staff._count.qualifications,
        courseCount: staff._count.coursesTaught,
        experienceCount: staff._count.experiences,
        declaredInterests,
        confirmedResearchAreas,
        verifiedPublicationCount: distinctVerifiedPubIds.size
      };
    },

    async areOrgFiltersCompatible(facultyId?: string, departmentId?: string): Promise<boolean> {
      if (facultyId) {
        const faculty = await prisma.faculty.findFirst({
          where: { id: facultyId, isActive: true },
          select: { id: true }
        });
        if (!faculty) return false;
      }

      if (departmentId) {
        const department = await prisma.department.findFirst({
          where: {
            id: departmentId,
            isActive: true,
            faculty: { isActive: true },
            ...(facultyId ? { facultyId } : {})
          },
          select: { id: true }
        });
        if (!department) return false;
      }

      return true;
    },

    async getVerifiedCoAuthorCounts(subjectStaffId: string): Promise<Map<string, number>> {
      return getVerifiedCoAuthorPublicationCounts(prisma, subjectStaffId);
    },

    async findStructuredOverlapCandidateIds(params: {
      subjectDeclaredInterestIds: readonly string[];
      subjectConfirmedAreaIds: readonly string[];
      subjectSpecializations: readonly string[];
      filters: CollaboratorStructuredFilterParams;
      candidateLimit: number;
    }): Promise<{ staffIds: string[]; truncated: boolean }> {
      const { filters } = params;
      if (filters.onlyStaffIds && filters.onlyStaffIds.length === 0) {
        return { staffIds: [], truncated: false };
      }

      const normalizedSpecs = Array.from(
        new Set(
          params.subjectSpecializations
            .map((s) => s.trim().replace(/\s+/g, " ").toLowerCase())
            .filter(Boolean)
        )
      );

      const overlapOr: Prisma.Sql[] = [];
      if (params.subjectDeclaredInterestIds.length > 0) {
        overlapOr.push(
          Prisma.sql`EXISTS (
            SELECT 1
            FROM "staff_research_interests" sri_ov
            JOIN "research_areas" ra_ov ON ra_ov."id" = sri_ov."area_id"
            WHERE sri_ov."staff_id" = s."id"
              AND sri_ov."source" = 'MANUAL'::"ClassificationSource"
              AND sri_ov."is_confirmed" = TRUE
              AND ra_ov."is_active" = TRUE
              AND sri_ov."area_id" IN (${Prisma.join(params.subjectDeclaredInterestIds)})
          )`
        );
      }
      if (params.subjectConfirmedAreaIds.length > 0) {
        overlapOr.push(
          Prisma.sql`EXISTS (
            SELECT 1
            FROM "publication_authors" pa_ov
            JOIN "publications" pub_ov ON pub_ov."id" = pa_ov."publication_id"
            JOIN "publication_research_areas" pra_ov ON pra_ov."publication_id" = pub_ov."id"
            JOIN "research_areas" ra_ov ON ra_ov."id" = pra_ov."area_id"
            WHERE pa_ov."staff_id" = s."id"
              AND pub_ov."status" = 'VERIFIED'::"PublicationStatus"
              AND pra_ov."is_confirmed" = TRUE
              AND ra_ov."is_active" = TRUE
              AND pra_ov."area_id" IN (${Prisma.join(params.subjectConfirmedAreaIds)})
          )`
        );
      }
      if (normalizedSpecs.length > 0) {
        overlapOr.push(
          Prisma.sql`EXISTS (
            SELECT 1 FROM unnest(s."specializations") AS sp_ov
            WHERE LOWER(BTRIM(sp_ov)) IN (${Prisma.join(normalizedSpecs)})
          )`
        );
      }

      if (overlapOr.length === 0) {
        return { staffIds: [], truncated: false };
      }

      const conditions: Prisma.Sql[] = [
        Prisma.sql`s."is_profile_public" = TRUE`,
        Prisma.sql`u."role" = 'STAFF'::"Role"`,
        Prisma.sql`u."status" = 'ACTIVE'::"UserStatus"`,
        Prisma.sql`s."id" <> ${filters.excludeStaffId}`,
        Prisma.sql`(${Prisma.join(overlapOr, " OR ")})`
      ];

      if (filters.excludeDepartmentId) {
        conditions.push(Prisma.sql`s."department_id" <> ${filters.excludeDepartmentId}`);
      }
      if (filters.excludeFacultyId) {
        conditions.push(Prisma.sql`d."faculty_id" <> ${filters.excludeFacultyId}`);
      }
      if (filters.excludeStaffIds && filters.excludeStaffIds.length > 0) {
        conditions.push(Prisma.sql`s."id" NOT IN (${Prisma.join(filters.excludeStaffIds)})`);
      }
      if (filters.onlyStaffIds && filters.onlyStaffIds.length > 0) {
        conditions.push(Prisma.sql`s."id" IN (${Prisma.join(filters.onlyStaffIds)})`);
      }
      if (filters.facultyId) {
        conditions.push(Prisma.sql`d."faculty_id" = ${filters.facultyId}`);
      }
      if (filters.departmentId) {
        conditions.push(Prisma.sql`s."department_id" = ${filters.departmentId}`);
      }
      if (filters.rank) {
        conditions.push(Prisma.sql`s."academic_rank" = ${filters.rank}`);
      }
      if (filters.specialization) {
        conditions.push(
          Prisma.sql`EXISTS (
            SELECT 1 FROM unnest(s."specializations") AS sp_f
            WHERE LOWER(sp_f) = LOWER(${filters.specialization})
          )`
        );
      }
      if (filters.researchArea) {
        conditions.push(
          Prisma.sql`EXISTS (
            SELECT 1
            FROM "staff_research_interests" sri_f
            JOIN "research_areas" ra_f ON ra_f."id" = sri_f."area_id"
            WHERE sri_f."staff_id" = s."id"
              AND sri_f."area_id" = ${filters.researchArea}
              AND sri_f."source" = 'MANUAL'::"ClassificationSource"
              AND sri_f."is_confirmed" = TRUE
              AND ra_f."is_active" = TRUE
          )`
        );
      }
      if (filters.publicationResearchAreaId) {
        conditions.push(
          Prisma.sql`EXISTS (
            SELECT 1
            FROM "publication_authors" pa_f
            JOIN "publications" pub_f ON pub_f."id" = pa_f."publication_id"
            JOIN "publication_research_areas" pra_f ON pra_f."publication_id" = pub_f."id"
            JOIN "research_areas" ra_f ON ra_f."id" = pra_f."area_id"
            WHERE pa_f."staff_id" = s."id"
              AND pub_f."status" = 'VERIFIED'::"PublicationStatus"
              AND pra_f."area_id" = ${filters.publicationResearchAreaId}
              AND pra_f."is_confirmed" = TRUE
              AND ra_f."is_active" = TRUE
          )`
        );
      }

      const boundedLimit = Math.max(1, Math.min(params.candidateLimit, 200));
      const fetchLimit = boundedLimit + 1;
      const whereSql = Prisma.join(conditions, " AND ");

      const rows = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT DISTINCT s."id"
        FROM "academic_staff" s
        INNER JOIN "users" u ON u."id" = s."user_id"
        INNER JOIN "departments" d ON d."id" = s."department_id"
        INNER JOIN "faculties" f ON f."id" = d."faculty_id"
        WHERE ${whereSql}
        ORDER BY s."id" ASC
        LIMIT ${fetchLimit}
      `);

      const truncated = rows.length > boundedLimit;
      return {
        staffIds: (truncated ? rows.slice(0, boundedLimit) : rows).map((r) => r.id),
        truncated
      };
    },

    async hydrateEligibleCandidates(
      staffIds: readonly string[]
    ): Promise<CollaboratorCandidateHydrationRow[]> {
      if (staffIds.length === 0) return [];
      const rows = await prisma.academicStaff.findMany({
        where: {
          id: { in: [...staffIds] },
          ...PUBLIC_ACADEMIC_STAFF_WHERE
        },
        select: candidateHydrationSelect
      });

      return rows.map((row) => {
        const distinctPubIds = new Set<string>();
        const confirmedMap = new Map<string, { id: string; name: string; slug: string }>();

        for (const auth of row.authorships) {
          distinctPubIds.add(auth.publicationId);
          for (const pra of auth.publication.researchAreas) {
            if (!confirmedMap.has(pra.area.id)) {
              confirmedMap.set(pra.area.id, pra.area);
            }
          }
        }

        return {
          id: row.id,
          academicTitle: row.academicTitle,
          firstName: row.firstName,
          middleName: row.middleName,
          lastName: row.lastName,
          academicRank: row.academicRank,
          photoUrl: row.photoUrl,
          specializations: row.specializations,
          teachingInterests: row.teachingInterests,
          department: row.department,
          qualifications: row.qualifications,
          interests: row.interests,
          verifiedPublicationCount: distinctPubIds.size,
          confirmedResearchAreas: Array.from(confirmedMap.values()).sort((a, b) =>
            a.name.localeCompare(b.name)
          )
        };
      });
    },

    async getFilterOptions() {
      return publicRepo.getPublicStaffFilterOptions();
    }
  };
}
