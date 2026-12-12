import {
  ClassificationSource,
  Prisma,
  PublicationStatus,
  PublicationType,
  SuggestionReviewDecision,
  type PrismaClient
} from "@prisma/client";
import { calculatePagination } from "../../utils/pagination";
import { ACADEMIC_RANKS, type AcademicRank } from "../staff/staff.constants";
import { buildStaffDisplayName } from "../staff/staff.types";
import {
  PUBLIC_ACADEMIC_STAFF_WHERE,
  PUBLIC_ACTIVE_DEPARTMENT_WHERE,
  PUBLIC_ACTIVE_FACULTY_WHERE,
  PUBLIC_CONFIRMED_MANUAL_INTEREST_WHERE,
  PUBLIC_HOMEPAGE_LIMITS,
  VERIFIED_PUBLICATION_WHERE
} from "./public-eligibility";
import {
  normalizePublicationSearchQuery,
  scoreConventionalPublicationMatch
} from "./public-publication-search";
import {
  MAX_RELATED_PUBLICATIONS,
  rankRelatedPublications
} from "./public-related-publications";
import {
  escapeLikePattern,
  normalizeConventionalSearchQuery,
  scoreConventionalStaffMatch
} from "./public-staff-search";
import { isExactStaffNameMatch } from "../search/hybrid-ranking";
import { computePublicStaffResearchSummary } from "./public-staff-statistics";
import { aggregatePublicExpertiseAreas } from "./public.mapper";
import type {
  PublicAcademicStaffRow,
  PublicFacultyCardDto,
  PublicFilterFacultyOption,
  PublicFilterRankOption,
  PublicPublicationActiveAuthorDto,
  PublicPublicationDetailRow,
  PublicPublicationDirectoryParams,
  PublicPublicationFilterFacultyOption,
  PublicPublicationFilterOptionsDto,
  PublicPublicationFilterResearchAreaOption,
  PublicPublicationFilterTypeOption,
  PublicPublicationFilterYearOption,
  PublicPublicationRow,
  PublicRepository,
  PublicResearchAreaDto,
  PublicStaffDirectoryParams,
  PublicStaffFilterOptionsDto,
  PublicStaffProfileRow,
  PublicStaffSearchHydrationRow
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

const searchableStaffSelect = Prisma.validator<Prisma.AcademicStaffSelect>()({
  ...academicStaffSelect,
  biography: true,
  teachingInterests: true,
  qualifications: {
    select: {
      degree: true,
      fieldOfStudy: true,
      institution: true,
      year: true
    },
    orderBy: [{ year: "desc" }, { createdAt: "desc" }]
  },
  coursesTaught: {
    select: {
      title: true,
      code: true
    }
  },
  experiences: {
    select: {
      role: true,
      institution: true
    }
  },
  authorships: {
    where: {
      publication: {
        status: PublicationStatus.VERIFIED
      }
    },
    select: {
      publication: {
        select: {
          title: true,
          keywords: true
        }
      }
    }
  }
});

const searchHydrationStaffSelect = Prisma.validator<Prisma.AcademicStaffSelect>()({
  ...academicStaffSelect,
  teachingInterests: true,
  qualifications: {
    select: {
      degree: true,
      fieldOfStudy: true,
      institution: true,
      year: true
    },
    orderBy: [{ year: "desc" }, { createdAt: "desc" }]
  },
  coursesTaught: {
    select: {
      title: true,
      code: true
    }
  },
  experiences: {
    select: {
      role: true,
      institution: true
    }
  },
  authorships: {
    where: {
      publication: {
        status: PublicationStatus.VERIFIED
      }
    },
    select: {
      publication: {
        select: {
          title: true,
          keywords: true,
          researchAreas: {
            where: {
              isConfirmed: true,
              area: { isActive: true }
            },
            select: {
              area: {
                select: {
                  name: true
                }
              }
            }
          },
          keywordSuggestions: {
            where: {
              decision: SuggestionReviewDecision.ACCEPTED
            },
            orderBy: { rank: "asc" },
            select: {
              phrase: true
            }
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
  doi: true,
  url: true,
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

const publicProfileSelect = Prisma.validator<Prisma.AcademicStaffSelect>()({
  id: true,
  academicTitle: true,
  firstName: true,
  middleName: true,
  lastName: true,
  academicRank: true,
  biography: true,
  photoUrl: true,
  specializations: true,
  teachingInterests: true,
  orcid: true,
  scholarUrl: true,
  websiteUrl: true,
  officeLocation: true,
  isProfilePublic: true,
  publicEmail: true,
  publicOfficeLocation: true,
  user: {
    select: {
      email: true,
      role: true,
      status: true
    }
  },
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
      id: true,
      degree: true,
      fieldOfStudy: true,
      institution: true,
      year: true,
      description: true
    },
    orderBy: [{ year: "desc" }, { createdAt: "desc" }],
    take: 50
  },
  coursesTaught: {
    select: {
      id: true,
      title: true,
      code: true,
      level: true,
      description: true
    },
    orderBy: [{ code: "asc" }, { title: "asc" }, { createdAt: "desc" }],
    take: 50
  },
  experiences: {
    select: {
      id: true,
      role: true,
      institution: true,
      category: true,
      startYear: true,
      endYear: true,
      isCurrent: true,
      description: true
    },
    orderBy: [{ isCurrent: "desc" }, { startYear: "desc" }, { createdAt: "desc" }],
    take: 50
  },
  achievements: {
    select: {
      id: true,
      title: true,
      issuer: true,
      category: true,
      year: true,
      description: true
    },
    orderBy: [{ year: "desc" }, { createdAt: "desc" }],
    take: 50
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
  }
});

type StaffCardRowPayload = Prisma.AcademicStaffGetPayload<{ select: typeof academicStaffSelect }>;

function toStaffCardRow(row: StaffCardRowPayload): PublicAcademicStaffRow {
  return {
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
  };
}

function compareByNameAsc(
  a: { lastName: string; firstName: string; id: string },
  b: { lastName: string; firstName: string; id: string }
): number {
  return (
    a.lastName.localeCompare(b.lastName) ||
    a.firstName.localeCompare(b.firstName) ||
    a.id.localeCompare(b.id)
  );
}

export function createPrismaPublicRepository(prisma: PrismaClient): PublicRepository {
  /**
   * Validates active faculty/department relationship before directory queries.
   * Prevents incompatible URL pairs (e.g. a department belonging to a different faculty
   * or an archived org unit) from silently returning unrelated records.
   */
  async function areOrgFiltersCompatible(
    facultyId?: string,
    departmentId?: string
  ): Promise<boolean> {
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
  }

  /**
   * Safe parameterized PostgreSQL pre-filter for conventional text search & case-insensitive
   * specialization array matching. Strictly scoped to eligible public staff and authorized
   * public fields ONLY (never searches email, office_location, staff_code, unverified
   * publications, or publication_reviews).
   */
  async function findMatchingPublicStaffIds(
    params: PublicStaffDirectoryParams,
    tokens: string[]
  ): Promise<string[]> {
    const conditions: Prisma.Sql[] = [
      Prisma.sql`s.is_profile_public = TRUE`,
      Prisma.sql`u.role = 'STAFF'`,
      Prisma.sql`u.status = 'ACTIVE'`
    ];

    if (params.facultyId) {
      conditions.push(Prisma.sql`d.faculty_id = ${params.facultyId}`);
    }
    if (params.departmentId) {
      conditions.push(Prisma.sql`s.department_id = ${params.departmentId}`);
    }
    if (params.rank) {
      conditions.push(Prisma.sql`s.academic_rank = ${params.rank}`);
    }
    if (params.specialization) {
      conditions.push(
        Prisma.sql`EXISTS (
          SELECT 1 FROM unnest(s.specializations) AS sp
          WHERE LOWER(sp) = LOWER(${params.specialization})
        )`
      );
    }
    if (params.researchArea) {
      conditions.push(
        Prisma.sql`EXISTS (
          SELECT 1
          FROM staff_research_interests sri
          JOIN research_areas ra ON ra.id = sri.area_id
          WHERE sri.staff_id = s.id
            AND sri.area_id = ${params.researchArea}
            AND sri.source = 'MANUAL'
            AND sri.is_confirmed = TRUE
            AND ra.is_active = TRUE
        )`
      );
    }
    if (params.publicationResearchAreaId) {
      conditions.push(
        Prisma.sql`EXISTS (
          SELECT 1
          FROM publication_authors pa
          JOIN publications pub ON pub.id = pa.publication_id
          JOIN publication_research_areas pra ON pra.publication_id = pub.id
          JOIN research_areas ra ON ra.id = pra.area_id
          WHERE pa.staff_id = s.id
            AND pub.status = 'VERIFIED'
            AND pra.area_id = ${params.publicationResearchAreaId}
            AND pra.is_confirmed = TRUE
            AND ra.is_active = TRUE
        )`
      );
    }

    for (const token of tokens) {
      const pattern = `%${escapeLikePattern(token)}%`;
      conditions.push(
        Prisma.sql`(
          s.first_name ILIKE ${pattern} ESCAPE '\\'
          OR COALESCE(s.middle_name, '') ILIKE ${pattern} ESCAPE '\\'
          OR s.last_name ILIKE ${pattern} ESCAPE '\\'
          OR COALESCE(s.academic_title, '') ILIKE ${pattern} ESCAPE '\\'
          OR s.academic_rank ILIKE ${pattern} ESCAPE '\\'
          OR COALESCE(s.biography, '') ILIKE ${pattern} ESCAPE '\\'
          OR d.name ILIKE ${pattern} ESCAPE '\\'
          OR f.name ILIKE ${pattern} ESCAPE '\\'
          OR EXISTS (
            SELECT 1 FROM unnest(s.specializations) AS sp
            WHERE sp ILIKE ${pattern} ESCAPE '\\'
          )
          OR EXISTS (
            SELECT 1 FROM unnest(s.teaching_interests) AS ti
            WHERE ti ILIKE ${pattern} ESCAPE '\\'
          )
          OR EXISTS (
            SELECT 1 FROM qualifications q
            WHERE q.staff_id = s.id
              AND (
                q.degree ILIKE ${pattern} ESCAPE '\\'
                OR q.field_of_study ILIKE ${pattern} ESCAPE '\\'
                OR q.institution ILIKE ${pattern} ESCAPE '\\'
              )
          )
          OR EXISTS (
            SELECT 1 FROM courses_taught ct
            WHERE ct.staff_id = s.id
              AND (
                ct.title ILIKE ${pattern} ESCAPE '\\'
                OR COALESCE(ct.code, '') ILIKE ${pattern} ESCAPE '\\'
              )
          )
          OR EXISTS (
            SELECT 1 FROM staff_experiences se
            WHERE se.staff_id = s.id
              AND (
                se.role ILIKE ${pattern} ESCAPE '\\'
                OR se.institution ILIKE ${pattern} ESCAPE '\\'
              )
          )
          OR EXISTS (
            SELECT 1
            FROM staff_research_interests sri
            JOIN research_areas ra ON ra.id = sri.area_id
            WHERE sri.staff_id = s.id
              AND sri.source = 'MANUAL'
              AND sri.is_confirmed = TRUE
              AND ra.is_active = TRUE
              AND ra.name ILIKE ${pattern} ESCAPE '\\'
          )
          OR EXISTS (
            SELECT 1
            FROM publication_authors pa
            JOIN publications pub ON pub.id = pa.publication_id
            WHERE pa.staff_id = s.id
              AND pub.status = 'VERIFIED'
              AND (
                pub.title ILIKE ${pattern} ESCAPE '\\'
                OR EXISTS (
                  SELECT 1 FROM unnest(pub.keywords) AS kw
                  WHERE kw ILIKE ${pattern} ESCAPE '\\'
                )
              )
          )
        )`
      );
    }

    const whereSql = Prisma.join(conditions, " AND ");
    const rows = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT DISTINCT s.id
      FROM academic_staff s
      JOIN users u ON u.id = s.user_id
      JOIN departments d ON d.id = s.department_id
      JOIN faculties f ON f.id = d.faculty_id
      WHERE ${whereSql}
    `);

    return rows.map((row) => row.id);
  }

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

      const academicStaff: PublicAcademicStaffRow[] = rawStaff.map(toStaffCardRow);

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
    },

    async searchPublicStaffDirectory(params: PublicStaffDirectoryParams) {
      const totalPublicStaff = await prisma.academicStaff.count({
        where: PUBLIC_ACADEMIC_STAFF_WHERE
      });

      if (totalPublicStaff === 0) {
        return { items: [], total: 0, totalPublicStaff: 0 };
      }

      const orgCompatible = await areOrgFiltersCompatible(params.facultyId, params.departmentId);
      if (!orgCompatible) {
        return { items: [], total: 0, totalPublicStaff };
      }

      const normalizedQuery = params.q ? normalizeConventionalSearchQuery(params.q) : null;
      const hasTextQuery = normalizedQuery !== null && normalizedQuery.tokens.length > 0;
      const needsArrayRawSearch = hasTextQuery || Boolean(params.specialization);

      const { skip, take } = calculatePagination(params.page, params.limit, 0);

      if (!needsArrayRawSearch) {
        const where: Prisma.AcademicStaffWhereInput = {
          ...PUBLIC_ACADEMIC_STAFF_WHERE,
          ...(params.departmentId ? { departmentId: params.departmentId } : {}),
          ...(params.facultyId ? { department: { facultyId: params.facultyId } } : {}),
          ...(params.rank ? { academicRank: params.rank } : {}),
          ...(params.researchArea
            ? {
                interests: {
                  some: {
                    ...PUBLIC_CONFIRMED_MANUAL_INTEREST_WHERE,
                    areaId: params.researchArea
                  }
                }
              }
            : {}),
          ...(params.publicationResearchAreaId
            ? {
                authorships: {
                  some: {
                    publication: {
                      status: PublicationStatus.VERIFIED,
                      researchAreas: {
                        some: {
                          areaId: params.publicationResearchAreaId,
                          isConfirmed: true,
                          area: { isActive: true }
                        }
                      }
                    }
                  }
                }
              }
            : {})
        };

        const orderBy: Prisma.AcademicStaffOrderByWithRelationInput[] =
          params.sort === "name_desc"
            ? [{ lastName: "desc" }, { firstName: "desc" }, { id: "asc" }]
            : [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }];

        const [total, rows] = await Promise.all([
          prisma.academicStaff.count({ where }),
          prisma.academicStaff.findMany({
            where,
            orderBy,
            skip,
            take,
            select: academicStaffSelect
          })
        ]);

        return {
          items: rows.map(toStaffCardRow),
          total,
          totalPublicStaff
        };
      }

      // Parameterized PostgreSQL pre-filter handles TEXT[] specializations, teaching_interests, and verified keywords safely
      const matchedIds = await findMatchingPublicStaffIds(
        params,
        normalizedQuery ? normalizedQuery.tokens : []
      );

      if (matchedIds.length === 0) {
        return { items: [], total: 0, totalPublicStaff };
      }

      if (!hasTextQuery || params.sort !== "relevance") {
        const orderBy: Prisma.AcademicStaffOrderByWithRelationInput[] =
          params.sort === "name_desc"
            ? [{ lastName: "desc" }, { firstName: "desc" }, { id: "asc" }]
            : [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }];

        const rows = await prisma.academicStaff.findMany({
          where: {
            id: { in: matchedIds },
            ...PUBLIC_ACADEMIC_STAFF_WHERE
          },
          orderBy,
          skip,
          take,
          select: academicStaffSelect
        });

        return {
          items: rows.map(toStaffCardRow),
          total: matchedIds.length,
          totalPublicStaff
        };
      }

      // Relevance-ranked conventional search
      const candidateRows = await prisma.academicStaff.findMany({
        where: {
          id: { in: matchedIds },
          ...PUBLIC_ACADEMIC_STAFF_WHERE
        },
        select: searchableStaffSelect
      });

      const scored = candidateRows
        .map((row) => ({
          row,
          score: scoreConventionalStaffMatch(
            {
              academicTitle: row.academicTitle,
              firstName: row.firstName,
              middleName: row.middleName,
              lastName: row.lastName,
              academicRank: row.academicRank,
              biography: row.biography,
              specializations: row.specializations,
              teachingInterests: row.teachingInterests,
              departmentName: row.department.name,
              facultyName: row.department.faculty.name,
              qualifications: row.qualifications,
              coursesTaught: row.coursesTaught,
              experiences: row.experiences,
              researchInterestNames: row.interests.map((i) => i.area.name),
              verifiedPublications: row.authorships.map((a) => a.publication)
            },
            normalizedQuery!
          )
        }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score || compareByNameAsc(a.row, b.row));

      const pageSlice = scored.slice(skip, skip + take).map(({ row }) => ({
        id: row.id,
        academicTitle: row.academicTitle,
        firstName: row.firstName,
        middleName: row.middleName,
        lastName: row.lastName,
        academicRank: row.academicRank,
        photoUrl: row.photoUrl,
        specializations: row.specializations,
        department: row.department,
        qualifications: row.qualifications.slice(0, PUBLIC_HOMEPAGE_LIMITS.qualificationsPerCard),
        interests: row.interests,
        verifiedPublicationCount: row._count.authorships
      }));

      return {
        items: pageSlice,
        total: scored.length,
        totalPublicStaff
      };
    },

    async checkPublicStaffSearchPreconditions(params: {
      facultyId?: string;
      departmentId?: string;
    }) {
      const [totalPublicStaff, orgCompatible] = await Promise.all([
        prisma.academicStaff.count({ where: PUBLIC_ACADEMIC_STAFF_WHERE }),
        areOrgFiltersCompatible(params.facultyId, params.departmentId)
      ]);
      return { totalPublicStaff, orgCompatible };
    },

    async searchConventionalStaffCandidates(
      params: PublicStaffDirectoryParams,
      candidateLimit: number
    ) {
      const normalizedQuery = params.q ? normalizeConventionalSearchQuery(params.q) : null;
      if (!normalizedQuery || normalizedQuery.tokens.length === 0) {
        return { candidates: [], totalExactMatches: 0, truncated: false };
      }

      const matchedIds = await findMatchingPublicStaffIds(params, normalizedQuery.tokens);
      if (matchedIds.length === 0) {
        return { candidates: [], totalExactMatches: 0, truncated: false };
      }

      const candidateRows = await prisma.academicStaff.findMany({
        where: {
          id: { in: matchedIds },
          ...PUBLIC_ACADEMIC_STAFF_WHERE
        },
        select: searchableStaffSelect
      });

      const scored = candidateRows
        .map((row) => ({
          row,
          isExactName: isExactStaffNameMatch(row, normalizedQuery),
          score: scoreConventionalStaffMatch(
            {
              academicTitle: row.academicTitle,
              firstName: row.firstName,
              middleName: row.middleName,
              lastName: row.lastName,
              academicRank: row.academicRank,
              biography: row.biography,
              specializations: row.specializations,
              teachingInterests: row.teachingInterests,
              departmentName: row.department.name,
              facultyName: row.department.faculty.name,
              qualifications: row.qualifications,
              coursesTaught: row.coursesTaught,
              experiences: row.experiences,
              researchInterestNames: row.interests.map((i) => i.area.name),
              verifiedPublications: row.authorships.map((a) => a.publication)
            },
            normalizedQuery
          )
        }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score || compareByNameAsc(a.row, b.row));

      const boundedLimit = Math.max(1, Math.min(candidateLimit, 200));
      const truncated = scored.length > boundedLimit;
      const candidates = scored.slice(0, boundedLimit).map((entry, idx) => ({
        staffId: entry.row.id,
        rank: idx + 1,
        score: entry.score,
        isExactName: entry.isExactName,
        firstName: entry.row.firstName,
        lastName: entry.row.lastName
      }));

      return {
        candidates,
        totalExactMatches: scored.length,
        truncated
      };
    },

    async hydratePublicStaffForSearch(
      staffIds: readonly string[]
    ): Promise<PublicStaffSearchHydrationRow[]> {
      if (staffIds.length === 0) return [];
      const rows = await prisma.academicStaff.findMany({
        where: {
          id: { in: [...staffIds] },
          ...PUBLIC_ACADEMIC_STAFF_WHERE
        },
        select: searchHydrationStaffSelect
      });

      return rows.map((row) => ({
        id: row.id,
        academicTitle: row.academicTitle,
        firstName: row.firstName,
        middleName: row.middleName,
        lastName: row.lastName,
        academicRank: row.academicRank,
        photoUrl: row.photoUrl,
        specializations: row.specializations,
        department: row.department,
        qualifications: row.qualifications.slice(0, PUBLIC_HOMEPAGE_LIMITS.qualificationsPerCard),
        allQualifications: row.qualifications,
        interests: row.interests,
        verifiedPublicationCount: row._count.authorships,
        teachingInterests: row.teachingInterests,
        coursesTaught: row.coursesTaught,
        experiences: row.experiences,
        verifiedPublications: row.authorships.map((a) => ({
          title: a.publication.title,
          keywords: a.publication.keywords,
          confirmedResearchAreas: a.publication.researchAreas.map((ra) => ra.area.name),
          confirmedExtractedKeywords: a.publication.keywordSuggestions.map((kw) => kw.phrase)
        }))
      }));
    },

    async getPublicStaffFilterOptions(): Promise<PublicStaffFilterOptionsDto> {
      const [rawFaculties, rawRankCounts, rawSpecializations, rawAreas] = await Promise.all([
        prisma.faculty.findMany({
          where: PUBLIC_ACTIVE_FACULTY_WHERE,
          orderBy: [{ name: "asc" }, { id: "asc" }],
          select: {
            id: true,
            name: true,
            code: true,
            departments: {
              where: { isActive: true },
              orderBy: [{ name: "asc" }, { id: "asc" }],
              select: {
                id: true,
                name: true,
                code: true,
                facultyId: true,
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
        prisma.academicStaff.groupBy({
          by: ["academicRank"],
          where: PUBLIC_ACADEMIC_STAFF_WHERE,
          _count: { _all: true }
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
        })
      ]);

      const faculties: PublicFilterFacultyOption[] = rawFaculties.map((faculty) => ({
        id: faculty.id,
        name: faculty.name,
        code: faculty.code,
        discoverableStaffCount: faculty.departments.reduce(
          (sum, dept) => sum + dept._count.staff,
          0
        ),
        departments: faculty.departments.map((dept) => ({
          id: dept.id,
          name: dept.name,
          code: dept.code,
          facultyId: dept.facultyId,
          discoverableStaffCount: dept._count.staff
        }))
      }));

      const rankCountMap = new Map<string, number>(
        rawRankCounts.map((entry) => [entry.academicRank, entry._count._all])
      );
      const ranks: PublicFilterRankOption[] = ACADEMIC_RANKS.map((rank: AcademicRank) => ({
        rank,
        discoverableStaffCount: rankCountMap.get(rank) ?? 0
      }));

      const specializations = aggregatePublicExpertiseAreas(rawSpecializations, 100);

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
        );

      return {
        countScope: "overall_public_directory",
        faculties,
        ranks,
        specializations,
        researchAreas
      };
    },

    async findPublicStaffProfileById(
      staffId: string,
      initialPublicationLimit: number
    ): Promise<PublicStaffProfileRow | null> {
      const profile = await prisma.academicStaff.findFirst({
        where: {
          id: staffId,
          ...PUBLIC_ACADEMIC_STAFF_WHERE
        },
        select: publicProfileSelect
      });

      if (!profile) {
        return null;
      }

      const verifiedWhere: Prisma.PublicationWhereInput = {
        status: PublicationStatus.VERIFIED,
        authors: {
          some: { staffId }
        }
      };

      const [summaryRows, initialItems, derivedAreaRows] = await Promise.all([
        prisma.publication.findMany({
          where: verifiedWhere,
          select: {
            id: true,
            year: true,
            type: true,
            authors: {
              select: {
                staffId: true,
                staff: {
                  select: {
                    id: true,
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
          }
        }),
        prisma.publication.findMany({
          where: verifiedWhere,
          orderBy: [{ year: "desc" }, { verifiedAt: "desc" }, { id: "asc" }],
          take: initialPublicationLimit,
          select: publicPublicationSelect
        }),
        prisma.$queryRaw<
          Array<{ id: string; name: string; slug: string; pub_count: bigint }>
        >(Prisma.sql`
          SELECT
            ra.id,
            ra.name,
            ra.slug,
            COUNT(DISTINCT p.id)::bigint AS pub_count
          FROM publication_research_areas pra
          JOIN research_areas ra ON ra.id = pra.area_id
          JOIN publications p ON p.id = pra.publication_id
          JOIN publication_authors pa ON pa.publication_id = p.id
          WHERE pa.staff_id = ${staffId}
            AND p.status = 'VERIFIED'
            AND pra.is_confirmed = TRUE
            AND ra.is_active = TRUE
          GROUP BY ra.id, ra.name, ra.slug
          ORDER BY pub_count DESC, ra.name ASC
        `)
      ]);

      const researchSummary = computePublicStaffResearchSummary({
        staffId: profile.id,
        declaredResearchInterestCount: profile.interests.length,
        verifiedPublications: summaryRows
      });

      const publicationDerivedResearchAreas = derivedAreaRows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        verifiedPublicationCount: Number(row.pub_count)
      }));

      return {
        ...profile,
        researchSummary,
        publicationDerivedResearchAreas,
        initialPublications: {
          items: initialItems,
          total: researchSummary.verifiedPublicationCount
        }
      };
    },

    async listPublicStaffPublications(staffId: string, page: number, limit: number) {
      const eligible = await prisma.academicStaff.findFirst({
        where: {
          id: staffId,
          ...PUBLIC_ACADEMIC_STAFF_WHERE
        },
        select: { id: true }
      });

      if (!eligible) {
        return null;
      }

      const verifiedWhere: Prisma.PublicationWhereInput = {
        status: PublicationStatus.VERIFIED,
        authors: {
          some: { staffId }
        }
      };

      const { skip, take } = calculatePagination(page, limit, 0);

      const [total, items] = await Promise.all([
        prisma.publication.count({ where: verifiedWhere }),
        prisma.publication.findMany({
          where: verifiedWhere,
          orderBy: [{ year: "desc" }, { verifiedAt: "desc" }, { id: "asc" }],
          skip,
          take,
          select: publicPublicationSelect
        })
      ]);

      return { items, total };
    },

    async searchPublicPublicationsDirectory(params: PublicPublicationDirectoryParams) {
      const totalVerifiedPublications = await prisma.publication.count({
        where: VERIFIED_PUBLICATION_WHERE
      });

      if (totalVerifiedPublications === 0) {
        return {
          items: [],
          total: 0,
          totalVerifiedPublications: 0,
          activeAuthor: null
        };
      }

      // Resolve optional authorId strictly against publicly discoverable academic staff
      let activeAuthor: PublicPublicationActiveAuthorDto | null = null;
      if (params.authorId) {
        const eligibleAuthor = await prisma.academicStaff.findFirst({
          where: {
            id: params.authorId,
            ...PUBLIC_ACADEMIC_STAFF_WHERE
          },
          select: {
            id: true,
            academicTitle: true,
            firstName: true,
            middleName: true,
            lastName: true,
            academicRank: true
          }
        });
        if (!eligibleAuthor) {
          return {
            items: [],
            total: 0,
            totalVerifiedPublications,
            activeAuthor: null
          };
        }
        activeAuthor = {
          id: eligibleAuthor.id,
          displayName: buildStaffDisplayName(eligibleAuthor),
          academicRank: eligibleAuthor.academicRank
        };
      }

      // Validate active faculty/department relationship
      const orgCompatible = await areOrgFiltersCompatible(params.facultyId, params.departmentId);
      if (!orgCompatible) {
        return {
          items: [],
          total: 0,
          totalVerifiedPublications,
          activeAuthor
        };
      }

      const normalizedQuery = params.q ? normalizePublicationSearchQuery(params.q) : null;
      const hasTextQuery =
        normalizedQuery !== null &&
        (normalizedQuery.tokens.length > 0 || normalizedQuery.doiCandidate !== null);

      const { skip, take } = calculatePagination(params.page, params.limit, 0);

      // Build year range filter
      let yearFilter: Prisma.IntNullableFilter | undefined;
      if (params.year !== undefined) {
        yearFilter = { equals: params.year };
      } else if (params.fromYear !== undefined || params.toYear !== undefined) {
        yearFilter = {
          ...(params.fromYear !== undefined ? { gte: params.fromYear } : {}),
          ...(params.toYear !== undefined ? { lte: params.toYear } : {})
        };
      }

      // Conservative organizational attribution privacy:
      // Restrict current faculty/department filters to authors whose current profiles are publicly discoverable,
      // and require a combined facultyId + departmentId filter to be satisfied on the SAME author relationship.
      const orgAuthorWhere: Prisma.PublicationAuthorWhereInput | undefined =
        params.facultyId || params.departmentId
          ? {
              staff: {
                ...PUBLIC_ACADEMIC_STAFF_WHERE,
                ...(params.departmentId ? { departmentId: params.departmentId } : {}),
                ...(params.facultyId ? { department: { facultyId: params.facultyId } } : {})
              }
            }
          : undefined;

      const authorConditions: Prisma.PublicationWhereInput[] = [];
      if (orgAuthorWhere) {
        authorConditions.push({ authors: { some: orgAuthorWhere } });
      }
      if (params.authorId) {
        authorConditions.push({ authors: { some: { staffId: params.authorId } } });
      }

      const baseWhere: Prisma.PublicationWhereInput = {
        ...VERIFIED_PUBLICATION_WHERE,
        ...(params.type ? { type: params.type } : {}),
        ...(yearFilter ? { year: yearFilter } : {}),
        ...(params.researchArea
          ? {
              researchAreas: {
                some: {
                  areaId: params.researchArea,
                  isConfirmed: true,
                  area: { isActive: true }
                }
              }
            }
          : {}),
        ...(authorConditions.length > 0 ? { AND: authorConditions } : {})
      };

      const buildOrderBy = (
        sort: PublicPublicationDirectoryParams["sort"]
      ): Prisma.PublicationOrderByWithRelationInput[] => {
        switch (sort) {
          case "year_asc":
            return [{ year: { sort: "asc", nulls: "last" } }, { title: "asc" }, { id: "asc" }];
          case "title_asc":
            return [{ title: "asc" }, { year: { sort: "desc", nulls: "last" } }, { id: "asc" }];
          case "verified_desc":
            return [
              { verifiedAt: { sort: "desc", nulls: "last" } },
              { year: { sort: "desc", nulls: "last" } },
              { id: "asc" }
            ];
          case "year_desc":
          case "relevance":
          default:
            return [
              { year: { sort: "desc", nulls: "last" } },
              { verifiedAt: { sort: "desc", nulls: "last" } },
              { id: "asc" }
            ];
        }
      };

      if (!hasTextQuery) {
        const [total, items] = await Promise.all([
          prisma.publication.count({ where: baseWhere }),
          prisma.publication.findMany({
            where: baseWhere,
            orderBy: buildOrderBy(params.sort),
            skip,
            take,
            select: publicPublicationSelect
          })
        ]);

        return {
          items,
          total,
          totalVerifiedPublications,
          activeAuthor
        };
      }

      // Safe parameterized PostgreSQL pre-filter for verified conventional text & DOI search.
      // Strictly excludes DRAFT/PENDING/REJECTED, publication_reviews, private emails, private bios, and office locations.
      const conditions: Prisma.Sql[] = [Prisma.sql`p.status = 'VERIFIED'`];

      if (params.type) {
        conditions.push(Prisma.sql`p.type = ${params.type}::"PublicationType"`);
      }
      if (params.year !== undefined) {
        conditions.push(Prisma.sql`p.year = ${params.year}`);
      } else {
        if (params.fromYear !== undefined) {
          conditions.push(Prisma.sql`p.year >= ${params.fromYear}`);
        }
        if (params.toYear !== undefined) {
          conditions.push(Prisma.sql`p.year <= ${params.toYear}`);
        }
      }
      if (params.authorId) {
        conditions.push(
          Prisma.sql`EXISTS (
            SELECT 1 FROM publication_authors pa_filter
            WHERE pa_filter.publication_id = p.id
              AND pa_filter.staff_id = ${params.authorId}
          )`
        );
      }
      if (params.facultyId || params.departmentId) {
        const orgSubConditions: Prisma.Sql[] = [
          Prisma.sql`pa_org.publication_id = p.id`,
          Prisma.sql`s_org.is_profile_public = TRUE`,
          Prisma.sql`u_org.role = 'STAFF'`,
          Prisma.sql`u_org.status = 'ACTIVE'`
        ];
        if (params.departmentId) {
          orgSubConditions.push(Prisma.sql`s_org.department_id = ${params.departmentId}`);
        }
        if (params.facultyId) {
          orgSubConditions.push(Prisma.sql`d_org.faculty_id = ${params.facultyId}`);
        }
        const orgJoin = Prisma.join(orgSubConditions, " AND ");
        conditions.push(
          Prisma.sql`EXISTS (
            SELECT 1
            FROM publication_authors pa_org
            JOIN academic_staff s_org ON s_org.id = pa_org.staff_id
            JOIN users u_org ON u_org.id = s_org.user_id
            JOIN departments d_org ON d_org.id = s_org.department_id
            WHERE ${orgJoin}
          )`
        );
      }
      if (params.researchArea) {
        conditions.push(
          Prisma.sql`EXISTS (
            SELECT 1
            FROM publication_research_areas pra
            JOIN research_areas ra ON ra.id = pra.area_id
            WHERE pra.publication_id = p.id
              AND pra.area_id = ${params.researchArea}
              AND pra.is_confirmed = TRUE
              AND ra.is_active = TRUE
          )`
        );
      }

      if (normalizedQuery!.doiCandidate) {
        const doiPattern = `%${escapeLikePattern(normalizedQuery!.doiCandidate)}%`;
        conditions.push(Prisma.sql`LOWER(COALESCE(p.doi, '')) LIKE ${doiPattern} ESCAPE '\\'`);
      } else {
        for (const token of normalizedQuery!.tokens) {
          const pattern = `%${escapeLikePattern(token)}%`;
          conditions.push(
            Prisma.sql`(
              p.title ILIKE ${pattern} ESCAPE '\\'
              OR COALESCE(p.abstract, '') ILIKE ${pattern} ESCAPE '\\'
              OR COALESCE(p.venue, '') ILIKE ${pattern} ESCAPE '\\'
              OR COALESCE(p.doi, '') ILIKE ${pattern} ESCAPE '\\'
              OR EXISTS (
                SELECT 1 FROM unnest(p.keywords) AS kw
                WHERE kw ILIKE ${pattern} ESCAPE '\\'
              )
              OR EXISTS (
                SELECT 1
                FROM publication_authors pa_s
                LEFT JOIN academic_staff s_s ON s_s.id = pa_s.staff_id
                WHERE pa_s.publication_id = p.id
                  AND (
                    pa_s.name ILIKE ${pattern} ESCAPE '\\'
                    OR COALESCE(s_s.first_name, '') ILIKE ${pattern} ESCAPE '\\'
                    OR COALESCE(s_s.middle_name, '') ILIKE ${pattern} ESCAPE '\\'
                    OR COALESCE(s_s.last_name, '') ILIKE ${pattern} ESCAPE '\\'
                    OR COALESCE(s_s.academic_title, '') ILIKE ${pattern} ESCAPE '\\'
                  )
              )
              OR EXISTS (
                SELECT 1
                FROM publication_research_areas pra_s
                JOIN research_areas ra_s ON ra_s.id = pra_s.area_id
                WHERE pra_s.publication_id = p.id
                  AND pra_s.is_confirmed = TRUE
                  AND ra_s.is_active = TRUE
                  AND ra_s.name ILIKE ${pattern} ESCAPE '\\'
              )
            )`
          );
        }
      }

      const whereSql = Prisma.join(conditions, " AND ");
      const matchedRows = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT DISTINCT p.id
        FROM publications p
        WHERE ${whereSql}
      `);
      const matchedIds = matchedRows.map((row) => row.id);

      if (matchedIds.length === 0) {
        return {
          items: [],
          total: 0,
          totalVerifiedPublications,
          activeAuthor
        };
      }

      if (params.sort !== "relevance") {
        const items = await prisma.publication.findMany({
          where: {
            id: { in: matchedIds },
            ...VERIFIED_PUBLICATION_WHERE
          },
          orderBy: buildOrderBy(params.sort),
          skip,
          take,
          select: publicPublicationSelect
        });

        return {
          items,
          total: matchedIds.length,
          totalVerifiedPublications,
          activeAuthor
        };
      }

      // Deterministic relevance scoring over matched verified publications
      const candidates = await prisma.publication.findMany({
        where: {
          id: { in: matchedIds },
          ...VERIFIED_PUBLICATION_WHERE
        },
        select: {
          ...publicPublicationSelect,
          researchAreas: {
            where: {
              isConfirmed: true,
              area: { isActive: true }
            },
            select: {
              area: { select: { name: true } }
            }
          }
        }
      });

      const scored = candidates
        .map((row) => {
          const authorDisplayNames = row.authors.map((a) =>
            a.staffId && a.staff ? buildStaffDisplayName(a.staff) : a.name
          );
          const score = scoreConventionalPublicationMatch(
            {
              title: row.title,
              abstract: row.abstract,
              venue: row.venue,
              doi: row.doi,
              keywords: row.keywords,
              authorDisplayNames,
              researchAreaNames: row.researchAreas.map((r) => r.area.name)
            },
            normalizedQuery!
          );
          return { row, score };
        })
        .filter((entry) => entry.score > 0)
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          const yearA = a.row.year ?? -1;
          const yearB = b.row.year ?? -1;
          if (yearB !== yearA) return yearB - yearA;
          const verA = a.row.verifiedAt ? a.row.verifiedAt.getTime() : 0;
          const verB = b.row.verifiedAt ? b.row.verifiedAt.getTime() : 0;
          if (verB !== verA) return verB - verA;
          return a.row.id.localeCompare(b.row.id);
        });

      const pageItems: PublicPublicationRow[] = scored.slice(skip, skip + take).map(({ row }) => ({
        id: row.id,
        title: row.title,
        type: row.type,
        year: row.year,
        venue: row.venue,
        doi: row.doi,
        url: row.url,
        abstract: row.abstract,
        keywords: row.keywords,
        verifiedAt: row.verifiedAt,
        authors: row.authors
      }));

      return {
        items: pageItems,
        total: scored.length,
        totalVerifiedPublications,
        activeAuthor
      };
    },

    async getPublicPublicationFilterOptions(): Promise<PublicPublicationFilterOptionsDto> {
      const [
        rawTypes,
        rawYears,
        rawFaculties,
        facultyCounts,
        deptCounts,
        rawResearchAreas
      ] = await Promise.all([
        prisma.publication.groupBy({
          by: ["type"],
          where: VERIFIED_PUBLICATION_WHERE,
          _count: { _all: true }
        }),
        prisma.publication.groupBy({
          by: ["year"],
          where: {
            ...VERIFIED_PUBLICATION_WHERE,
            year: { not: null }
          },
          _count: { _all: true },
          orderBy: { year: "desc" }
        }),
        prisma.faculty.findMany({
          where: PUBLIC_ACTIVE_FACULTY_WHERE,
          orderBy: [{ name: "asc" }, { id: "asc" }],
          select: {
            id: true,
            name: true,
            code: true,
            departments: {
              where: { isActive: true },
              orderBy: [{ name: "asc" }, { id: "asc" }],
              select: {
                id: true,
                name: true,
                code: true,
                facultyId: true
              }
            }
          }
        }),
        // Unique verified publication counts per active faculty (scoped to publicly eligible internal authors)
        prisma.$queryRaw<Array<{ faculty_id: string; pub_count: bigint }>>(Prisma.sql`
          SELECT d.faculty_id, COUNT(DISTINCT p.id) AS pub_count
          FROM publications p
          JOIN publication_authors pa ON pa.publication_id = p.id
          JOIN academic_staff s ON s.id = pa.staff_id
          JOIN users u ON u.id = s.user_id
          JOIN departments d ON d.id = s.department_id
          JOIN faculties f ON f.id = d.faculty_id
          WHERE p.status = 'VERIFIED'
            AND s.is_profile_public = TRUE
            AND u.role = 'STAFF'
            AND u.status = 'ACTIVE'
            AND d.is_active = TRUE
            AND f.is_active = TRUE
          GROUP BY d.faculty_id
        `),
        prisma.$queryRaw<Array<{ department_id: string; pub_count: bigint }>>(Prisma.sql`
          SELECT s.department_id, COUNT(DISTINCT p.id) AS pub_count
          FROM publications p
          JOIN publication_authors pa ON pa.publication_id = p.id
          JOIN academic_staff s ON s.id = pa.staff_id
          JOIN users u ON u.id = s.user_id
          JOIN departments d ON d.id = s.department_id
          JOIN faculties f ON f.id = d.faculty_id
          WHERE p.status = 'VERIFIED'
            AND s.is_profile_public = TRUE
            AND u.role = 'STAFF'
            AND u.status = 'ACTIVE'
            AND d.is_active = TRUE
            AND f.is_active = TRUE
          GROUP BY s.department_id
        `),
        prisma.researchArea.findMany({
          where: { isActive: true },
          select: {
            id: true,
            name: true,
            slug: true,
            _count: {
              select: {
                publications: {
                  where: {
                    isConfirmed: true,
                    publication: VERIFIED_PUBLICATION_WHERE
                  }
                }
              }
            }
          }
        })
      ]);

      const typeCountMap = new Map<PublicationType, number>(
        rawTypes.map((row) => [row.type, row._count._all])
      );
      const types: PublicPublicationFilterTypeOption[] = Object.values(PublicationType).map(
        (type) => ({
          type,
          verifiedPublicationCount: typeCountMap.get(type) ?? 0
        })
      );

      const years: PublicPublicationFilterYearOption[] = rawYears
        .filter((row): row is { year: number; _count: { _all: number } } => row.year !== null)
        .map((row) => ({
          year: row.year,
          verifiedPublicationCount: row._count._all
        }));

      const facultyCountMap = new Map<string, number>(
        facultyCounts.map((r) => [r.faculty_id, Number(r.pub_count)])
      );
      const deptCountMap = new Map<string, number>(
        deptCounts.map((r) => [r.department_id, Number(r.pub_count)])
      );

      const faculties: PublicPublicationFilterFacultyOption[] = rawFaculties.map((faculty) => ({
        id: faculty.id,
        name: faculty.name,
        code: faculty.code,
        verifiedPublicationCount: facultyCountMap.get(faculty.id) ?? 0,
        departments: faculty.departments.map((dept) => ({
          id: dept.id,
          name: dept.name,
          code: dept.code,
          facultyId: dept.facultyId,
          verifiedPublicationCount: deptCountMap.get(dept.id) ?? 0
        }))
      }));

      const researchAreas: PublicPublicationFilterResearchAreaOption[] = rawResearchAreas
        .map((area) => ({
          id: area.id,
          name: area.name,
          slug: area.slug,
          verifiedPublicationCount: area._count.publications
        }))
        .filter((area) => area.verifiedPublicationCount > 0)
        .sort(
          (a, b) =>
            b.verifiedPublicationCount - a.verifiedPublicationCount ||
            a.name.localeCompare(b.name)
        );

      return {
        countScope: "overall_verified_publications",
        types,
        years,
        faculties,
        researchAreas
      };
    },

    async findRelatedPublicPublications(publicationId: string) {
      const source = await prisma.publication.findFirst({
        where: {
          id: publicationId,
          ...VERIFIED_PUBLICATION_WHERE
        },
        select: {
          id: true,
          keywords: true,
          authors: {
            where: { staffId: { not: null } },
            select: { staffId: true }
          },
          researchAreas: {
            where: {
              isConfirmed: true,
              area: { isActive: true }
            },
            select: { areaId: true }
          }
        }
      });

      if (!source) {
        return null;
      }

      const sourceAreaIds = source.researchAreas.map((r) => r.areaId);
      const sourceAuthorIds = source.authors
        .map((a) => a.staffId)
        .filter((id): id is string => id !== null);
      const sourceKeywords = source.keywords
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);

      if (
        sourceAreaIds.length === 0 &&
        sourceAuthorIds.length === 0 &&
        sourceKeywords.length === 0
      ) {
        return [];
      }

      // Bounded candidate query for verified publications sharing at least one metadata signal
      const orSignals: Prisma.Sql[] = [];
      if (sourceAreaIds.length > 0) {
        orSignals.push(
          Prisma.sql`EXISTS (
            SELECT 1 FROM publication_research_areas pra
            WHERE pra.publication_id = p.id
              AND pra.is_confirmed = TRUE
              AND pra.area_id IN (${Prisma.join(sourceAreaIds)})
          )`
        );
      }
      if (sourceKeywords.length > 0) {
        orSignals.push(
          Prisma.sql`EXISTS (
            SELECT 1 FROM unnest(p.keywords) AS kw
            WHERE LOWER(TRIM(kw)) IN (${Prisma.join(sourceKeywords)})
          )`
        );
      }
      if (sourceAuthorIds.length > 0) {
        orSignals.push(
          Prisma.sql`EXISTS (
            SELECT 1 FROM publication_authors pa
            WHERE pa.publication_id = p.id
              AND pa.staff_id IN (${Prisma.join(sourceAuthorIds)})
          )`
        );
      }

      const signalSql = Prisma.join(orSignals, " OR ");
      const candidateIdRows = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT DISTINCT p.id
        FROM publications p
        WHERE p.status = 'VERIFIED'
          AND p.id <> ${source.id}
          AND (${signalSql})
        LIMIT 50
      `);

      const candidateIds = candidateIdRows.map((r) => r.id);
      if (candidateIds.length === 0) {
        return [];
      }

      const candidates = await prisma.publication.findMany({
        where: {
          id: { in: candidateIds },
          ...VERIFIED_PUBLICATION_WHERE
        },
        select: {
          ...publicPublicationSelect,
          researchAreas: {
            where: {
              isConfirmed: true,
              area: { isActive: true }
            },
            select: { areaId: true }
          }
        }
      });

      const ranked = rankRelatedPublications(
        {
          id: source.id,
          researchAreaIds: sourceAreaIds,
          keywords: source.keywords,
          internalAuthorStaffIds: sourceAuthorIds
        },
        candidates.map((c) => ({
          id: c.id,
          year: c.year,
          verifiedAt: c.verifiedAt,
          researchAreaIds: c.researchAreas.map((r) => r.areaId),
          keywords: c.keywords,
          internalAuthorStaffIds: c.authors
            .map((a) => a.staffId)
            .filter((id): id is string => id !== null),
          row: c
        })),
        MAX_RELATED_PUBLICATIONS
      );

      return ranked.map<PublicPublicationRow>(({ row }) => ({
        id: row.id,
        title: row.title,
        type: row.type,
        year: row.year,
        venue: row.venue,
        doi: row.doi,
        url: row.url,
        abstract: row.abstract,
        keywords: row.keywords,
        verifiedAt: row.verifiedAt,
        authors: row.authors
      }));
    },

    async findPublicPublicationById(
      publicationId: string
    ): Promise<PublicPublicationDetailRow | null> {
      const publication = await prisma.publication.findFirst({
        where: {
          id: publicationId,
          ...VERIFIED_PUBLICATION_WHERE
        },
        select: {
          id: true,
          title: true,
          abstract: true,
          type: true,
          year: true,
          venue: true,
          doi: true,
          url: true,
          keywords: true,
          verifiedAt: true,
          authors: {
            orderBy: { position: "asc" },
            select: {
              name: true,
              affiliation: true,
              staffId: true,
              position: true,
              isCorresponding: true,
              staff: {
                select: {
                  id: true,
                  academicTitle: true,
                  firstName: true,
                  middleName: true,
                  lastName: true,
                  academicRank: true,
                  photoUrl: true,
                  isProfilePublic: true,
                  user: {
                    select: {
                      role: true,
                      status: true
                    }
                  },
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
                  }
                }
              }
            }
          },
          researchAreas: {
            where: {
              isConfirmed: true,
              area: { isActive: true }
            },
            select: {
              source: true,
              area: {
                select: {
                  id: true,
                  name: true,
                  slug: true
                }
              }
            }
          },
          keywordSuggestions: {
            where: {
              decision: SuggestionReviewDecision.ACCEPTED
            },
            orderBy: [{ rank: "asc" }, { createdAt: "desc" }],
            select: {
              phrase: true
            }
          }
        }
      });

      if (!publication) {
        return null;
      }

      const relatedPublications = (await this.findRelatedPublicPublications(publicationId)) ?? [];

      return {
        ...publication,
        confirmedExtractedKeywords: publication.keywordSuggestions.map((k) => k.phrase),
        relatedPublications
      };
    }
  };
}
