import { ClassificationSource, Prisma, PublicationStatus, type PrismaClient } from "@prisma/client";
import {
  PUBLIC_ACADEMIC_STAFF_WHERE,
  PUBLIC_ACTIVE_DEPARTMENT_WHERE,
  PUBLIC_ACTIVE_FACULTY_WHERE,
  PUBLIC_CONFIRMED_MANUAL_INTEREST_WHERE,
  PUBLIC_HOMEPAGE_LIMITS,
  VERIFIED_PUBLICATION_WHERE
} from "./public-eligibility";
import { aggregatePublicExpertiseAreas } from "./public.mapper";
import type {
  PublicAcademicStaffRow,
  PublicFacultyCardDto,
  PublicPublicationRow,
  PublicRepository,
  PublicResearchAreaDto
} from "./public.types";

const academicStaffSelect = Prisma.validator<Prisma.AcademicStaffSelect>()({
  id: true,
  academicTitle: true,
  firstName: true,
  middleName: true,
  lastName: true,
  academicRank: true,
  photoUrl: true,
  specializations: true,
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
        publicAcademicStaff,
        activeFaculties,
        activeDepartments,
        verifiedPublications,
        rawStaff,
        rawFaculties,
        rawSpecializations,
        rawAreas,
        rawPublications
      ] = await Promise.all([
        prisma.academicStaff.count({ where: PUBLIC_ACADEMIC_STAFF_WHERE }),
        prisma.faculty.count({ where: PUBLIC_ACTIVE_FACULTY_WHERE }),
        prisma.department.count({ where: PUBLIC_ACTIVE_DEPARTMENT_WHERE }),
        prisma.publication.count({ where: VERIFIED_PUBLICATION_WHERE }),
        prisma.academicStaff.findMany({
          where: PUBLIC_ACADEMIC_STAFF_WHERE,
          // Neutral deterministic ordering: never ranked by publication count, rank, or completeness
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
          take: PUBLIC_HOMEPAGE_LIMITS.academicStaff,
          select: academicStaffSelect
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
              orderBy: [{ name: "asc" }, { id: "asc" }],
              select: {
                id: true,
                name: true,
                code: true,
                _count: {
                  select: {
                    staff: {
                      where: PUBLIC_ACADEMIC_STAFF_WHERE
                    }
                  }
                }
              }
            }
          }
        }),
        prisma.academicStaff.findMany({
          where: PUBLIC_ACADEMIC_STAFF_WHERE,
          select: { specializations: true }
        }),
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
                    staff: PUBLIC_ACADEMIC_STAFF_WHERE
                  }
                }
              }
            }
          }
        }),
        prisma.publication.findMany({
          where: VERIFIED_PUBLICATION_WHERE,
          orderBy: [{ verifiedAt: "desc" }, { createdAt: "desc" }, { id: "asc" }],
          take: PUBLIC_HOMEPAGE_LIMITS.recentPublications,
          select: publicPublicationSelect
        })
      ]);

      const academicStaff: PublicAcademicStaffRow[] = rawStaff.map((row) => ({
        id: row.id,
        academicTitle: row.academicTitle,
        firstName: row.firstName,
        middleName: row.middleName,
        lastName: row.lastName,
        academicRank: row.academicRank,
        photoUrl: row.photoUrl,
        specializations: row.specializations,
        department: row.department,
        qualifications: row.qualifications,
        interests: row.interests,
        verifiedPublicationCount: row._count.authorships
      }));

      const faculties: PublicFacultyCardDto[] = rawFaculties.map((faculty) => ({
        id: faculty.id,
        name: faculty.name,
        code: faculty.code,
        description: faculty.description,
        activeDepartmentCount: faculty.departments.length,
        discoverableStaffCount: faculty.departments.reduce(
          (sum, dept) => sum + dept._count.staff,
          0
        ),
        departments: faculty.departments.map((dept) => ({
          id: dept.id,
          name: dept.name,
          code: dept.code
        }))
      }));

      const expertiseAreas = aggregatePublicExpertiseAreas(
        rawSpecializations,
        PUBLIC_HOMEPAGE_LIMITS.expertiseAreas
      );

      const researchAreas: PublicResearchAreaDto[] = rawAreas
        .map((area) => ({
          id: area.id,
          name: area.name,
          slug: area.slug,
          description: area.description,
          discoverableStaffCount: area._count.staff
        }))
        .sort(
          (a, b) =>
            b.discoverableStaffCount - a.discoverableStaffCount ||
            a.name.localeCompare(b.name) ||
            a.id.localeCompare(b.id)
        )
        .slice(0, PUBLIC_HOMEPAGE_LIMITS.researchAreas);

      const recentPublications: PublicPublicationRow[] = rawPublications;

      return {
        statistics: {
          publicAcademicStaff,
          activeFaculties,
          activeDepartments,
          verifiedPublications
        },
        academicStaff,
        faculties,
        expertiseAreas,
        researchAreas,
        recentPublications
      };
    },

    async findPublicStaffPhotoKey(staffId: string) {
      const row = await prisma.academicStaff.findFirst({
        where: {
          id: staffId,
          ...PUBLIC_ACADEMIC_STAFF_WHERE
        },
        select: { photoUrl: true }
      });
      return row?.photoUrl ?? null;
    }
  };
}
