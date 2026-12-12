import { ClassificationSource, Prisma, PublicationStatus, type PrismaClient } from "@prisma/client";
import {
  PUBLIC_ACTIVE_DEPARTMENT_WHERE,
  PUBLIC_ACTIVE_FACULTY_WHERE,
  PUBLIC_CONFIRMED_MANUAL_INTEREST_WHERE,
  PUBLIC_HOMEPAGE_LIMITS,
  PUBLIC_RESEARCHER_WHERE,
  VERIFIED_PUBLICATION_WHERE
} from "./public-eligibility";
import type {
  PublicFacultyCardDto,
  PublicPublicationRow,
  PublicRepository,
  PublicResearchAreaDto,
  PublicResearcherRow
} from "./public.types";

const researcherSelect = Prisma.validator<Prisma.AcademicStaffSelect>()({
  id: true,
  academicTitle: true,
  firstName: true,
  middleName: true,
  lastName: true,
  academicRank: true,
  photoUrl: true,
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
  _count: {
    select: {
      authorships: {
        where: {
          publication: {
            status: PublicationStatus.VERIFIED
          }
        }
      }
    }
  }
});

const publicPublicationSelect = Prisma.validator<Prisma.PublicationSelect>()({
  id: true,
  title: true,
  type: true,
  year: true,
  venue: true,
  abstract: true,
  keywords: true,
  verifiedAt: true,
  authors: {
    orderBy: { position: "asc" },
    select: {
      name: true,
      staffId: true,
      position: true,
      staff: {
        select: {
          id: true,
          academicTitle: true,
          firstName: true,
          middleName: true,
          lastName: true,
          isProfilePublic: true,
          user: {
            select: {
              role: true,
              status: true
            }
          }
        }
      }
    }
  }
});

export function createPrismaPublicRepository(prisma: PrismaClient): PublicRepository {
  return {
    async getHomepageData() {
      const [
        discoverableResearchers,
        verifiedPublications,
        activeFaculties,
        activeDepartments,
        rawAreas,
        rawResearchers,
        rawPublications,
        rawFaculties
      ] = await Promise.all([
        prisma.academicStaff.count({ where: PUBLIC_RESEARCHER_WHERE }),
        prisma.publication.count({ where: VERIFIED_PUBLICATION_WHERE }),
        prisma.faculty.count({ where: PUBLIC_ACTIVE_FACULTY_WHERE }),
        prisma.department.count({ where: PUBLIC_ACTIVE_DEPARTMENT_WHERE }),
        prisma.researchArea.findMany({
          where: { isActive: true },
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            _count: {
              select: {
                staff: {
                  where: {
                    source: ClassificationSource.MANUAL,
                    isConfirmed: true,
                    staff: PUBLIC_RESEARCHER_WHERE
                  }
                }
              }
            }
          }
        }),
        prisma.academicStaff.findMany({
          where: PUBLIC_RESEARCHER_WHERE,
          // Neutral deterministic ordering (not ranked by completeness, rank, or output)
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
          take: PUBLIC_HOMEPAGE_LIMITS.featuredResearchers,
          select: researcherSelect
        }),
        prisma.publication.findMany({
          where: VERIFIED_PUBLICATION_WHERE,
          // Most recently verified publications first, deterministic secondary ordering
          orderBy: [{ verifiedAt: "desc" }, { createdAt: "desc" }, { id: "asc" }],
          take: PUBLIC_HOMEPAGE_LIMITS.recentPublications,
          select: publicPublicationSelect
        }),
        prisma.faculty.findMany({
          where: PUBLIC_ACTIVE_FACULTY_WHERE,
          orderBy: [{ name: "asc" }, { id: "asc" }],
          take: PUBLIC_HOMEPAGE_LIMITS.faculties,
          select: {
            id: true,
            name: true,
            code: true,
            description: true,
            departments: {
              where: { isActive: true },
              select: {
                id: true,
                _count: {
                  select: {
                    staff: {
                      where: PUBLIC_RESEARCHER_WHERE
                    }
                  }
                }
              }
            }
          }
        })
      ]);

      // Deterministic ordering: highest publicly discoverable researcher count DESC, then name ASC, id ASC
      const researchAreas: PublicResearchAreaDto[] = rawAreas
        .map((area) => ({
          id: area.id,
          name: area.name,
          slug: area.slug,
          description: area.description,
          discoverableResearcherCount: area._count.staff
        }))
        .sort(
          (a, b) =>
            b.discoverableResearcherCount - a.discoverableResearcherCount ||
            a.name.localeCompare(b.name) ||
            a.id.localeCompare(b.id)
        )
        .slice(0, PUBLIC_HOMEPAGE_LIMITS.researchAreas);

      const featuredResearchers: PublicResearcherRow[] = rawResearchers.map((row) => ({
        id: row.id,
        academicTitle: row.academicTitle,
        firstName: row.firstName,
        middleName: row.middleName,
        lastName: row.lastName,
        academicRank: row.academicRank,
        photoUrl: row.photoUrl,
        department: row.department,
        interests: row.interests,
        verifiedPublicationCount: row._count.authorships
      }));

      const recentPublications: PublicPublicationRow[] = rawPublications;

      const faculties: PublicFacultyCardDto[] = rawFaculties.map((faculty) => ({
        id: faculty.id,
        name: faculty.name,
        code: faculty.code,
        description: faculty.description,
        activeDepartmentCount: faculty.departments.length,
        discoverableResearcherCount: faculty.departments.reduce(
          (sum, dept) => sum + dept._count.staff,
          0
        )
      }));

      return {
        statistics: {
          discoverableResearchers,
          verifiedPublications,
          activeFaculties,
          activeDepartments
        },
        researchAreas,
        featuredResearchers,
        recentPublications,
        faculties
      };
    },

    async findPublicStaffPhotoKey(staffId: string) {
      const row = await prisma.academicStaff.findFirst({
        where: {
          id: staffId,
          ...PUBLIC_RESEARCHER_WHERE
        },
        select: { photoUrl: true }
      });
      return row?.photoUrl ?? null;
    }
  };
}
