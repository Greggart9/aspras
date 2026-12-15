import {
  ClassificationRunStatus,
  ClassificationSource,
  EmbeddingSourceType,
  EmbeddingStatus,
  IntelligenceJobStatus,
  Prisma,
  PublicationStatus,
  PublicationType,
  Role,
  UserStatus,
  type PrismaClient
} from "@prisma/client";
import { env } from "../../config/env";
import { AppError, notFound } from "../../utils/api-error";
import {
  INTELLIGENCE_EMBEDDING_DIMENSION,
  INTELLIGENCE_REPRESENTATION_VERSION
} from "../intelligence/intelligence.constants";
import { isStaffPubliclyDiscoverable } from "../public/public-eligibility";
import { calculateProfileCompleteness } from "../staff/profile-completeness";
import { computePublicEligibility } from "../staff/profile.mapper";
import { ACADEMIC_RANKS } from "../staff/staff.constants";
import { buildStaffDisplayName } from "../staff/staff.types";
import {
  ANALYTICS_DEFAULT_TREND_YEARS,
  ANALYTICS_MAX_YEAR_SPAN,
  ANALYTICS_MIN_YEAR,
  ANALYTICS_RECENT_SUBMISSIONS_LIMIT,
  ANALYTICS_TREND_TOP_AREAS_LIMIT,
  COMPLETENESS_BUCKET_LABELS,
  PROFILE_COMPLETENESS_BUCKET_THRESHOLD,
  ANALYTICS_ATTRIBUTION_MODE,
  ANALYTICS_REPORTING_TIMEZONE,
  getAnalyticsMaxYear,
  type CompletenessBucketKey
} from "./analytics.constants";
import {
  classifyCompletenessBucket,
  computeClassificationCoverage,
  fillAnnualTrendSeries,
  summarizeIndividualCoAuthorship,
  summarizeInstitutionalCoAuthorship,
  type VerifiedInternalAuthorRow
} from "./analytics-aggregations";
import type {
  AdminResearchAnalyticsQuery,
  AdminStaffAnalyticsQuery,
  StaffAnalyticsQuery
} from "./analytics.schema";
import type {
  AdminAnalyticsFilterOptionsDto,
  AdminCollaborationAnalyticsDto,
  AdminDashboardDto,
  AdminIntelligenceCoverageDto,
  AdminResearchAnalyticsDto,
  AdminResearchAreasAnalyticsDto,
  AdminStaffAnalyticsDto,
  AnalyticsMetadataDto,
  AnalyticsRepository,
  PublicationTypeCountDto,
  ResearchAreaCountDto,
  StaffAnalyticsDto,
  StaffDashboardSummaryDto
} from "./analytics.types";
import {
  classifyQualificationDegree,
  computeHighestQualificationSummary,
  getQualificationCategoryLabel
} from "./qualification-hierarchy";

function buildMetadata(options?: {
  researchAreaCountsMayOverlap?: boolean;
  organizationalCountsMayOverlap?: boolean;
  specializationCountsMayOverlap?: boolean;
}): AnalyticsMetadataDto {
  return {
    attribution: ANALYTICS_ATTRIBUTION_MODE,
    reportingTimezone: ANALYTICS_REPORTING_TIMEZONE,
    generatedAt: new Date().toISOString(),
    ...options
  };
}

function getDefaultTrendWindow(now: Date = new Date()): { startYear: number; endYear: number } {
  const currentYear = now.getUTCFullYear();
  return {
    startYear: Math.max(ANALYTICS_MIN_YEAR, currentYear - (ANALYTICS_DEFAULT_TREND_YEARS - 1)),
    endYear: currentYear
  };
}

function resolvePublicationYearBounds(
  query: { startYear?: number; endYear?: number },
  observedYears: readonly number[],
  now: Date = new Date()
): {
  isCustomYearRange: boolean;
  filterStartYear: number | undefined;
  filterEndYear: number | undefined;
  trendStartYear: number;
  trendEndYear: number;
} {
  const maxAllowed = getAnalyticsMaxYear(now);
  const currentYear = now.getUTCFullYear();
  const isCustomYearRange = query.startYear !== undefined || query.endYear !== undefined;

  if (isCustomYearRange) {
    let startYear = query.startYear;
    let endYear = query.endYear;
    if (startYear !== undefined && endYear === undefined) {
      endYear = Math.min(maxAllowed, Math.max(startYear, currentYear), startYear + ANALYTICS_MAX_YEAR_SPAN - 1);
    } else if (endYear !== undefined && startYear === undefined) {
      startYear = Math.max(ANALYTICS_MIN_YEAR, endYear - (ANALYTICS_DEFAULT_TREND_YEARS - 1));
    }
    const resolvedStart = startYear!;
    const resolvedEnd = endYear!;
    return {
      isCustomYearRange: true,
      filterStartYear: resolvedStart,
      filterEndYear: resolvedEnd,
      trendStartYear: resolvedStart,
      trendEndYear: resolvedEnd
    };
  }

  if (observedYears.length === 0) {
    const def = getDefaultTrendWindow(now);
    return {
      isCustomYearRange: false,
      filterStartYear: undefined,
      filterEndYear: undefined,
      trendStartYear: def.startYear,
      trendEndYear: def.endYear
    };
  }

  let minYear = observedYears[0]!;
  let maxYear = observedYears[0]!;
  for (const y of observedYears) {
    if (y < minYear) minYear = y;
    if (y > maxYear) maxYear = y;
  }

  const boundedEnd = Math.min(maxAllowed, Math.max(maxYear, currentYear));
  const boundedStart = Math.max(
    ANALYTICS_MIN_YEAR,
    Math.min(minYear, currentYear - (ANALYTICS_DEFAULT_TREND_YEARS - 1)),
    boundedEnd - (ANALYTICS_MAX_YEAR_SPAN - 1)
  );

  return {
    isCustomYearRange: false,
    filterStartYear: undefined,
    filterEndYear: undefined,
    trendStartYear: boundedStart,
    trendEndYear: boundedEnd
  };
}

function buildResearchPublicationWhereSql(filters: {
  startYear?: number;
  endYear?: number;
  facultyId?: string;
  departmentId?: string;
  rank?: string;
  publicationType?: PublicationType;
  researchAreaId?: string;
}): Prisma.Sql {
  const clauses: Prisma.Sql[] = [Prisma.sql`p."status" = 'VERIFIED'::"PublicationStatus"`];

  if (filters.startYear !== undefined) {
    clauses.push(Prisma.sql`p."year" >= ${filters.startYear}`);
  }
  if (filters.endYear !== undefined) {
    clauses.push(Prisma.sql`p."year" <= ${filters.endYear}`);
  }
  if (filters.publicationType) {
    clauses.push(Prisma.sql`p."type" = ${filters.publicationType}::"PublicationType"`);
  }
  if (filters.researchAreaId) {
    clauses.push(Prisma.sql`
      EXISTS (
        SELECT 1
        FROM "publication_research_areas" pra_f
        WHERE pra_f."publication_id" = p."id"
          AND pra_f."is_confirmed" = TRUE
          AND pra_f."area_id" = ${filters.researchAreaId}
      )
    `);
  }

  if (filters.facultyId || filters.departmentId || filters.rank) {
    const authorPredicates: Prisma.Sql[] = [
      Prisma.sql`pa_f."publication_id" = p."id"`,
      Prisma.sql`pa_f."staff_id" IS NOT NULL`,
      Prisma.sql`u_f."role" = 'STAFF'::"Role"`
    ];
    if (filters.facultyId) {
      authorPredicates.push(Prisma.sql`d_f."faculty_id" = ${filters.facultyId}`);
    }
    if (filters.departmentId) {
      authorPredicates.push(Prisma.sql`s_f."department_id" = ${filters.departmentId}`);
    }
    if (filters.rank) {
      authorPredicates.push(Prisma.sql`s_f."academic_rank" = ${filters.rank}`);
    }

    clauses.push(Prisma.sql`
      EXISTS (
        SELECT 1
        FROM "publication_authors" pa_f
        INNER JOIN "academic_staff" s_f ON s_f."id" = pa_f."staff_id"
        INNER JOIN "users" u_f ON u_f."id" = s_f."user_id"
        INNER JOIN "departments" d_f ON d_f."id" = s_f."department_id"
        WHERE ${Prisma.join(authorPredicates, " AND ")}
      )
    `);
  }

  return Prisma.join(clauses, " AND ");
}

function buildStaffWhereSql(filters: {
  facultyId?: string;
  departmentId?: string;
  rank?: string;
  accountStatus?: "all" | UserStatus;
}): Prisma.Sql {
  const clauses: Prisma.Sql[] = [Prisma.sql`u."role" = 'STAFF'::"Role"`];

  if (filters.accountStatus && filters.accountStatus !== "all") {
    clauses.push(Prisma.sql`u."status" = ${filters.accountStatus}::"UserStatus"`);
  }
  if (filters.facultyId) {
    clauses.push(Prisma.sql`d."faculty_id" = ${filters.facultyId}`);
  }
  if (filters.departmentId) {
    clauses.push(Prisma.sql`s."department_id" = ${filters.departmentId}`);
  }
  if (filters.rank) {
    clauses.push(Prisma.sql`s."academic_rank" = ${filters.rank}`);
  }

  return Prisma.join(clauses, " AND ");
}

async function assertOrganizationalCompatibility(
  tx: Prisma.TransactionClient,
  facultyId?: string,
  departmentId?: string
): Promise<void> {
  if (!departmentId) return;
  const dept = await tx.department.findUnique({
    where: { id: departmentId },
    select: { id: true, facultyId: true }
  });
  if (!dept) {
    throw new AppError(400, "VALIDATION_ERROR", "Selected department does not exist.", [
      { field: "query.departmentId", message: "Department was not found.", code: "custom" }
    ]);
  }
  if (facultyId && dept.facultyId !== facultyId) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Selected department does not belong to the selected faculty.",
      [
        {
          field: "query.departmentId",
          message: "Department does not belong to the selected faculty.",
          code: "custom"
        }
      ]
    );
  }
}

export function createPrismaAnalyticsRepository(prisma: PrismaClient): AnalyticsRepository {
  return {
    async getStaffDashboardSummary(userId: string): Promise<StaffDashboardSummaryDto> {
      const now = new Date();
      const defaultWindow = getDefaultTrendWindow(now);

      return prisma.$transaction(
        async (tx) => {
          const staff = await tx.academicStaff.findUnique({
            where: { userId },
            select: {
              id: true,
              staffCode: true,
              academicTitle: true,
              firstName: true,
              middleName: true,
              lastName: true,
              academicRank: true,
              photoUrl: true,
              biography: true,
              specializations: true,
              teachingInterests: true,
              orcid: true,
              scholarUrl: true,
              websiteUrl: true,
              isProfilePublic: true,
              publicEmail: true,
              publicOfficeLocation: true,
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
              },
              interests: {
                where: {
                  source: ClassificationSource.MANUAL,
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
                },
                orderBy: { area: { name: "asc" } }
              },
              _count: {
                select: {
                  qualifications: true,
                  coursesTaught: true,
                  experiences: true,
                  achievements: true
                }
              }
            }
          });

          if (!staff || staff.user.role !== Role.STAFF) {
            throw notFound("Academic staff profile was not found.");
          }

          const [
            submissionStatusCounts,
            recentSubmissions,
            verifiedAuthoredRows,
            classifiedAuthoredRows,
            coAuthorIdRows
          ] = await Promise.all([
            tx.publication.groupBy({
              by: ["status"],
              where: { submittedById: staff.id },
              _count: { _all: true }
            }),
            tx.publication.findMany({
              where: { submittedById: staff.id },
              orderBy: [{ updatedAt: "desc" }],
              take: ANALYTICS_RECENT_SUBMISSIONS_LIMIT,
              select: {
                id: true,
                title: true,
                type: true,
                year: true,
                status: true,
                submittedAt: true,
                verifiedAt: true,
                updatedAt: true
              }
            }),
            tx.$queryRaw<Array<{ id: string; year: number | null }>>(Prisma.sql`
              SELECT DISTINCT p."id", p."year"
              FROM "publications" p
              INNER JOIN "publication_authors" pa ON pa."publication_id" = p."id"
              WHERE p."status" = 'VERIFIED'::"PublicationStatus"
                AND pa."staff_id" = ${staff.id}
            `),
            tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
              SELECT DISTINCT p."id"
              FROM "publications" p
              INNER JOIN "publication_authors" pa ON pa."publication_id" = p."id"
              INNER JOIN "publication_research_areas" pra ON pra."publication_id" = p."id"
              WHERE p."status" = 'VERIFIED'::"PublicationStatus"
                AND pa."staff_id" = ${staff.id}
                AND pra."is_confirmed" = TRUE
            `),
            tx.$queryRaw<Array<{ coAuthorId: string }>>(Prisma.sql`
              SELECT DISTINCT pa_other."staff_id" AS "coAuthorId"
              FROM "publication_authors" pa_self
              INNER JOIN "publications" p ON p."id" = pa_self."publication_id"
              INNER JOIN "publication_authors" pa_other ON pa_other."publication_id" = p."id"
              WHERE p."status" = 'VERIFIED'::"PublicationStatus"
                AND pa_self."staff_id" = ${staff.id}
                AND pa_other."staff_id" IS NOT NULL
                AND pa_other."staff_id" <> ${staff.id}
            `)
          ]);

          const completeness = calculateProfileCompleteness({
            photoKey: staff.photoUrl,
            biography: staff.biography,
            specializationCount: staff.specializations.length,
            qualificationCount: staff._count.qualifications,
            teachingInterestCount: staff.teachingInterests.length,
            courseCount: staff._count.coursesTaught,
            experienceCount: staff._count.experiences,
            manualResearchInterestCount: staff.interests.length,
            orcid: staff.orcid,
            googleScholarUrl: staff.scholarUrl,
            websiteUrl: staff.websiteUrl
          });

          const eligibility = computePublicEligibility({
            user: { status: staff.user.status },
            isProfilePublic: staff.isProfilePublic,
            publicEmail: staff.publicEmail,
            publicOfficeLocation: staff.publicOfficeLocation
          });

          const statusMap = new Map<PublicationStatus, number>();
          for (const g of submissionStatusCounts) {
            statusMap.set(g.status, g._count._all);
          }

          const draftCount = statusMap.get(PublicationStatus.DRAFT) ?? 0;
          const pendingCount = statusMap.get(PublicationStatus.PENDING) ?? 0;
          const verifiedSubmittedCount = statusMap.get(PublicationStatus.VERIFIED) ?? 0;
          const rejectedCount = statusMap.get(PublicationStatus.REJECTED) ?? 0;

          const yearCounts = new Map<number, number>();
          for (const pub of verifiedAuthoredRows) {
            if (typeof pub.year === "number") {
              yearCounts.set(pub.year, (yearCounts.get(pub.year) ?? 0) + 1);
            }
          }

          const verifiedAuthoredCount = verifiedAuthoredRows.length;
          const classificationCoverage = computeClassificationCoverage(
            classifiedAuthoredRows.length,
            verifiedAuthoredCount
          );

          return {
            identity: {
              staffId: staff.id,
              displayName: buildStaffDisplayName({
                academicTitle: staff.academicTitle,
                firstName: staff.firstName,
                middleName: staff.middleName,
                lastName: staff.lastName
              }),
              staffCode: staff.staffCode,
              academicRank: staff.academicRank,
              department: {
                id: staff.department.id,
                name: staff.department.name,
                code: staff.department.code
              },
              faculty: {
                id: staff.department.faculty.id,
                name: staff.department.faculty.name,
                code: staff.department.faculty.code
              },
              isProfilePublic: staff.isProfilePublic,
              isEligibleForPublicDirectory: eligibility.isEligibleForPublicDirectory,
              publicProfileId: eligibility.isEligibleForPublicDirectory ? staff.id : null
            },
            profileCompleteness: {
              score: completeness.score,
              sections: completeness.sections,
              missingSections: completeness.sections
                .filter((s) => !s.completed)
                .map(({ key, label, weight }) => ({ key, label, weight })),
              note: "Measures recorded academic profile information rather than academic performance."
            },
            academicHighlights: {
              specializationCount: staff.specializations.length,
              specializations: staff.specializations,
              declaredResearchInterestCount: staff.interests.length,
              declaredResearchInterests: staff.interests.map((item) => ({
                areaId: item.area.id,
                name: item.area.name,
                slug: item.area.slug
              })),
              qualificationCount: staff._count.qualifications,
              courseCount: staff._count.coursesTaught,
              experienceCount: staff._count.experiences,
              achievementCount: staff._count.achievements
            },
            researchSummary: {
              verifiedAuthoredPublications: verifiedAuthoredCount,
              distinctInternalCoAuthors: coAuthorIdRows.length,
              classifiedVerifiedPublications: classifiedAuthoredRows.length,
              classificationCoverage
            },
            submissionWorkflow: {
              draftCount,
              pendingCount,
              verifiedCount: verifiedSubmittedCount,
              rejectedCount,
              totalSubmittedByMe:
                draftCount + pendingCount + verifiedSubmittedCount + rejectedCount
            },
            recentSubmissions: recentSubmissions.map((item) => ({
              id: item.id,
              title: item.title,
              type: item.type,
              year: item.year,
              status: item.status,
              submittedAt: item.submittedAt?.toISOString() ?? null,
              verifiedAt: item.verifiedAt?.toISOString() ?? null,
              updatedAt: item.updatedAt.toISOString()
            })),
            annualTrend: {
              startYear: defaultWindow.startYear,
              endYear: defaultWindow.endYear,
              points: fillAnnualTrendSeries(
                yearCounts,
                defaultWindow.startYear,
                defaultWindow.endYear
              )
            },
            metadata: buildMetadata()
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
      );
    },

    async getStaffAnalytics(
      userId: string,
      query: StaffAnalyticsQuery
    ): Promise<StaffAnalyticsDto> {
      const now = new Date();

      return prisma.$transaction(
        async (tx) => {
          const staff = await tx.academicStaff.findUnique({
            where: { userId },
            select: {
              id: true,
              departmentId: true,
              department: {
                select: {
                  facultyId: true
                }
              },
              user: { select: { role: true } },
              interests: {
                where: {
                  source: ClassificationSource.MANUAL,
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
                },
                orderBy: { area: { name: "asc" } }
              }
            }
          });

          if (!staff || staff.user.role !== Role.STAFF) {
            throw notFound("Academic staff profile was not found.");
          }

          const yearRangeRequested =
            query.startYear !== undefined || query.endYear !== undefined;

          const prelimBounds = yearRangeRequested
            ? resolvePublicationYearBounds(query, [], now)
            : null;

          const publications = await tx.publication.findMany({
            where: {
              status: PublicationStatus.VERIFIED,
              authors: {
                some: {
                  staffId: staff.id
                }
              },
              ...(prelimBounds
                ? {
                    year: {
                      gte: prelimBounds.filterStartYear,
                      lte: prelimBounds.filterEndYear
                    }
                  }
                : {})
            },
            orderBy: [{ year: "desc" }, { verifiedAt: "desc" }, { title: "asc" }],
            select: {
              id: true,
              title: true,
              type: true,
              year: true,
              venue: true,
              doi: true,
              verifiedAt: true,
              authors: {
                select: {
                  staffId: true,
                  staff: {
                    select: {
                      id: true,
                      academicTitle: true,
                      firstName: true,
                      middleName: true,
                      lastName: true,
                      academicRank: true,
                      isProfilePublic: true,
                      departmentId: true,
                      department: {
                        select: {
                          id: true,
                          name: true,
                          facultyId: true,
                          faculty: {
                            select: {
                              id: true,
                              name: true
                            }
                          }
                        }
                      },
                      user: {
                        select: {
                          role: true,
                          status: true
                        }
                      }
                    }
                  }
                }
              },
              researchAreas: {
                where: { isConfirmed: true },
                select: {
                  area: {
                    select: {
                      id: true,
                      name: true,
                      slug: true,
                      isActive: true
                    }
                  }
                }
              }
            }
          });

          const observedYears = publications
            .map((p) => p.year)
            .filter((y): y is number => typeof y === "number");

          const bounds = resolvePublicationYearBounds(query, observedYears, now);

          const yearCounts = new Map<number, number>();
          const typeCounts = new Map<PublicationType, number>();
          const areaMap = new Map<
            string,
            { areaId: string; name: string; slug: string; isActive: boolean; pubIds: Set<string> }
          >();
          const internalAuthorRows: VerifiedInternalAuthorRow[] = [];
          let classifiedCount = 0;

          const verifiedPublicationExportRows: StaffAnalyticsDto["verifiedPublicationExportRows"] =
            [];

          for (const pub of publications) {
            if (typeof pub.year === "number") {
              yearCounts.set(pub.year, (yearCounts.get(pub.year) ?? 0) + 1);
            }
            typeCounts.set(pub.type, (typeCounts.get(pub.type) ?? 0) + 1);

            if (pub.researchAreas.length > 0) {
              classifiedCount += 1;
            }

            const areaNames: string[] = [];
            for (const link of pub.researchAreas) {
              areaNames.push(link.area.name);
              let entry = areaMap.get(link.area.id);
              if (!entry) {
                entry = {
                  areaId: link.area.id,
                  name: link.area.name,
                  slug: link.area.slug,
                  isActive: link.area.isActive,
                  pubIds: new Set<string>()
                };
                areaMap.set(link.area.id, entry);
              }
              entry.pubIds.add(pub.id);
            }

            let internalAuthorCount = 0;
            let externalAuthorCount = 0;
            for (const author of pub.authors) {
              if (author.staff && author.staff.user.role === Role.STAFF) {
                internalAuthorCount += 1;
                internalAuthorRows.push({
                  publicationId: pub.id,
                  staffId: author.staff.id,
                  displayName: buildStaffDisplayName({
                    academicTitle: author.staff.academicTitle,
                    firstName: author.staff.firstName,
                    middleName: author.staff.middleName,
                    lastName: author.staff.lastName
                  }),
                  academicRank: author.staff.academicRank,
                  departmentId: author.staff.department.id,
                  departmentName: author.staff.department.name,
                  facultyId: author.staff.department.faculty.id,
                  facultyName: author.staff.department.faculty.name,
                  isPubliclyDiscoverable: isStaffPubliclyDiscoverable({
                    isProfilePublic: author.staff.isProfilePublic,
                    user: author.staff.user
                  })
                });
              } else {
                externalAuthorCount += 1;
              }
            }

            verifiedPublicationExportRows.push({
              publicationId: pub.id,
              title: pub.title,
              type: pub.type,
              year: pub.year,
              venue: pub.venue,
              doi: pub.doi,
              verifiedAt: pub.verifiedAt?.toISOString() ?? null,
              internalAuthorCount,
              externalAuthorCount,
              confirmedResearchAreas: areaNames.sort((a, b) => a.localeCompare(b))
            });
          }

          const coAuthorship = summarizeIndividualCoAuthorship(
            staff.id,
            staff.departmentId,
            staff.department.facultyId,
            internalAuthorRows
          );

          const classificationCoverage = computeClassificationCoverage(
            classifiedCount,
            publications.length
          );

          const publicationTypes: PublicationTypeCountDto[] = Array.from(typeCounts.entries())
            .map(([type, count]) => ({ type, count }))
            .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));

          const confirmedResearchAreas: ResearchAreaCountDto[] = Array.from(areaMap.values())
            .map((entry) => ({
              areaId: entry.areaId,
              name: entry.name,
              slug: entry.slug,
              isActive: entry.isActive,
              publicationCount: entry.pubIds.size
            }))
            .sort(
              (a, b) => b.publicationCount - a.publicationCount || a.name.localeCompare(b.name)
            );

          return {
            scope: {
              staffId: staff.id,
              startYear: bounds.trendStartYear,
              endYear: bounds.trendEndYear,
              isCustomYearRange: bounds.isCustomYearRange,
              publicationStatus: "VERIFIED"
            },
            summary: {
              verifiedAuthoredPublications: publications.length,
              classifiedPublications: classifiedCount,
              classificationCoverage,
              distinctInternalCoAuthors: coAuthorship.distinctInternalCoAuthors,
              multiInternalAuthorPublications: coAuthorship.multiInternalAuthorPublications,
              crossDepartmentPublications: coAuthorship.crossDepartmentPublications,
              crossFacultyPublications: coAuthorship.crossFacultyPublications
            },
            annualTrend: fillAnnualTrendSeries(
              yearCounts,
              bounds.trendStartYear,
              bounds.trendEndYear
            ),
            publicationTypes,
            confirmedResearchAreas,
            declaredResearchInterests: staff.interests.map((item) => ({
              areaId: item.area.id,
              name: item.area.name,
              slug: item.area.slug
            })),
            coAuthors: coAuthorship.coAuthors,
            verifiedPublicationExportRows,
            metadata: buildMetadata({ researchAreaCountsMayOverlap: true })
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
      );
    },

    async getAdminDashboard(): Promise<AdminDashboardDto> {
      const now = new Date();
      const defaultWindow = getDefaultTrendWindow(now);

      return prisma.$transaction(
        async (tx) => {
          const [
            staffRecords,
            activeFaculties,
            activeDepartments,
            pubStatusCounts,
            verifiedWithPubsRow,
            classifiedVerifiedCountRows,
            recentTrendRows,
            awaitingReviewRuns,
            failedIntelligenceJobs
          ] = await Promise.all([
            tx.academicStaff.findMany({
              where: { user: { role: Role.STAFF } },
              select: {
                id: true,
                photoUrl: true,
                biography: true,
                specializations: true,
                teachingInterests: true,
                orcid: true,
                scholarUrl: true,
                websiteUrl: true,
                isProfilePublic: true,
                user: {
                  select: {
                    status: true
                  }
                },
                interests: {
                  where: {
                    source: ClassificationSource.MANUAL,
                    isConfirmed: true
                  },
                  select: { areaId: true }
                },
                _count: {
                  select: {
                    qualifications: true,
                    coursesTaught: true,
                    experiences: true
                  }
                }
              }
            }),
            tx.faculty.count({ where: { isActive: true } }),
            tx.department.count({
              where: { isActive: true, faculty: { isActive: true } }
            }),
            tx.publication.groupBy({
              by: ["status"],
              _count: { _all: true }
            }),
            tx.$queryRaw<Array<{ staffCount: number }>>(Prisma.sql`
              SELECT COUNT(DISTINCT pa."staff_id")::int AS "staffCount"
              FROM "publication_authors" pa
              INNER JOIN "publications" p ON p."id" = pa."publication_id"
              INNER JOIN "academic_staff" s ON s."id" = pa."staff_id"
              INNER JOIN "users" u ON u."id" = s."user_id"
              WHERE p."status" = 'VERIFIED'::"PublicationStatus"
                AND u."role" = 'STAFF'::"Role"
            `),
            tx.$queryRaw<Array<{ classifiedCount: number }>>(Prisma.sql`
              SELECT COUNT(DISTINCT pra."publication_id")::int AS "classifiedCount"
              FROM "publication_research_areas" pra
              INNER JOIN "publications" p ON p."id" = pra."publication_id"
              WHERE p."status" = 'VERIFIED'::"PublicationStatus"
                AND pra."is_confirmed" = TRUE
            `),
            tx.$queryRaw<Array<{ year: number; count: number }>>(Prisma.sql`
              SELECT p."year"::int AS "year", COUNT(DISTINCT p."id")::int AS "count"
              FROM "publications" p
              WHERE p."status" = 'VERIFIED'::"PublicationStatus"
                AND p."year" >= ${defaultWindow.startYear}
                AND p."year" <= ${defaultWindow.endYear}
              GROUP BY p."year"
              ORDER BY p."year" ASC
            `),
            tx.publicationClassificationRun.count({
              where: {
                status: ClassificationRunStatus.AWAITING_REVIEW,
                publication: { status: PublicationStatus.VERIFIED }
              }
            }),
            tx.intelligenceJob.count({
              where: { status: IntelligenceJobStatus.FAILED }
            })
          ]);

          let activeAcademicStaff = 0;
          let invitedAcademicStaff = 0;
          let inactiveAcademicStaff = 0;
          let publiclyDiscoverableStaff = 0;
          let meetingThresholdCount = 0;
          let belowThresholdCount = 0;
          const bucketCounts: Record<CompletenessBucketKey, number> = {
            "80_100": 0,
            "50_79": 0,
            below_50: 0
          };

          for (const staff of staffRecords) {
            if (staff.user.status === UserStatus.ACTIVE) {
              activeAcademicStaff += 1;
              if (staff.isProfilePublic) {
                publiclyDiscoverableStaff += 1;
              }
            } else if (staff.user.status === UserStatus.INVITED) {
              invitedAcademicStaff += 1;
            } else if (staff.user.status === UserStatus.INACTIVE) {
              inactiveAcademicStaff += 1;
            }

            const completeness = calculateProfileCompleteness({
              photoKey: staff.photoUrl,
              biography: staff.biography,
              specializationCount: staff.specializations.length,
              qualificationCount: staff._count.qualifications,
              teachingInterestCount: staff.teachingInterests.length,
              courseCount: staff._count.coursesTaught,
              experienceCount: staff._count.experiences,
              manualResearchInterestCount: staff.interests.length,
              orcid: staff.orcid,
              googleScholarUrl: staff.scholarUrl,
              websiteUrl: staff.websiteUrl
            });

            const bucket = classifyCompletenessBucket(completeness.score);
            bucketCounts[bucket] += 1;
            if (completeness.score >= PROFILE_COMPLETENESS_BUCKET_THRESHOLD) {
              meetingThresholdCount += 1;
            } else {
              belowThresholdCount += 1;
            }
          }

          const pubStatusMap = new Map<PublicationStatus, number>();
          for (const g of pubStatusCounts) {
            pubStatusMap.set(g.status, g._count._all);
          }

          const uniqueVerifiedPublications = pubStatusMap.get(PublicationStatus.VERIFIED) ?? 0;
          const pendingPublicationSubmissions = pubStatusMap.get(PublicationStatus.PENDING) ?? 0;
          const rejectedPublicationSubmissions = pubStatusMap.get(PublicationStatus.REJECTED) ?? 0;
          const draftPublicationSubmissions = pubStatusMap.get(PublicationStatus.DRAFT) ?? 0;

          const totalAcademicStaff = staffRecords.length;
          const staffWithVerifiedPublications = Math.min(
            totalAcademicStaff,
            verifiedWithPubsRow[0]?.staffCount ?? 0
          );
          const staffWithZeroVerifiedPublications = Math.max(
            0,
            totalAcademicStaff - staffWithVerifiedPublications
          );

          const classifiedVerifiedPublications =
            classifiedVerifiedCountRows[0]?.classifiedCount ?? 0;

          const trendMap = new Map<number, number>(
            recentTrendRows.map((r) => [r.year, r.count])
          );

          return {
            population: {
              totalAcademicStaff,
              activeAcademicStaff,
              invitedAcademicStaff,
              inactiveAcademicStaff,
              publiclyDiscoverableStaff,
              activeFaculties,
              activeDepartments
            },
            profileCompleteness: {
              eligibleStaffCount: totalAcademicStaff,
              thresholdPercent: PROFILE_COMPLETENESS_BUCKET_THRESHOLD,
              meetingThresholdCount,
              belowThresholdCount,
              buckets: (["80_100", "50_79", "below_50"] as const).map((key) => ({
                key,
                label: COMPLETENESS_BUCKET_LABELS[key],
                count: bucketCounts[key]
              }))
            },
            researchOverview: {
              uniqueVerifiedPublications,
              staffWithVerifiedPublications,
              staffWithZeroVerifiedPublications,
              classifiedVerifiedPublications,
              classificationCoverage: computeClassificationCoverage(
                classifiedVerifiedPublications,
                uniqueVerifiedPublications
              ),
              recentAnnualTrend: {
                startYear: defaultWindow.startYear,
                endYear: defaultWindow.endYear,
                points: fillAnnualTrendSeries(
                  trendMap,
                  defaultWindow.startYear,
                  defaultWindow.endYear
                )
              }
            },
            workflowWorkload: {
              pendingPublicationSubmissions,
              rejectedPublicationSubmissions,
              draftPublicationSubmissions,
              classificationRunsAwaitingReview: awaitingReviewRuns,
              invitedStaffAccounts: invitedAcademicStaff,
              incompleteProfilesCount: belowThresholdCount,
              failedIntelligenceJobs
            },
            metadata: buildMetadata()
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
      );
    },

    async getAdminStaffAnalytics(
      query: AdminStaffAnalyticsQuery
    ): Promise<AdminStaffAnalyticsDto> {
      return prisma.$transaction(
        async (tx) => {
          await assertOrganizationalCompatibility(tx, query.facultyId, query.departmentId);

          const whereSql = buildStaffWhereSql(query);
          const staffWherePrisma: Prisma.AcademicStaffWhereInput = {
            user: {
              role: Role.STAFF,
              ...(query.accountStatus !== "all" ? { status: query.accountStatus } : {})
            },
            ...(query.departmentId ? { departmentId: query.departmentId } : {}),
            ...(query.facultyId ? { department: { facultyId: query.facultyId } } : {}),
            ...(query.rank ? { academicRank: query.rank } : {})
          };

          const [staffRecords, verifiedCountPerStaffRows] = await Promise.all([
            tx.academicStaff.findMany({
              where: staffWherePrisma,
              orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { staffCode: "asc" }],
              select: {
                id: true,
                staffCode: true,
                academicTitle: true,
                firstName: true,
                middleName: true,
                lastName: true,
                academicRank: true,
                photoUrl: true,
                biography: true,
                specializations: true,
                teachingInterests: true,
                orcid: true,
                scholarUrl: true,
                websiteUrl: true,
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
                    isActive: true,
                    faculty: {
                      select: {
                        id: true,
                        name: true,
                        code: true,
                        isActive: true
                      }
                    }
                  }
                },
                qualifications: {
                  select: {
                    degree: true
                  }
                },
                interests: {
                  where: {
                    source: ClassificationSource.MANUAL,
                    isConfirmed: true
                  },
                  select: { areaId: true }
                },
                _count: {
                  select: {
                    coursesTaught: true,
                    experiences: true
                  }
                }
              }
            }),
            tx.$queryRaw<Array<{ staffId: string; verifiedPubCount: number }>>(Prisma.sql`
              SELECT s."id" AS "staffId", COUNT(DISTINCT p."id")::int AS "verifiedPubCount"
              FROM "academic_staff" s
              INNER JOIN "users" u ON u."id" = s."user_id"
              INNER JOIN "departments" d ON d."id" = s."department_id"
              INNER JOIN "publication_authors" pa ON pa."staff_id" = s."id"
              INNER JOIN "publications" p ON p."id" = pa."publication_id"
              WHERE ${whereSql}
                AND p."status" = 'VERIFIED'::"PublicationStatus"
              GROUP BY s."id"
            `)
          ]);

          const verifiedCountMap = new Map<string, number>(
            verifiedCountPerStaffRows.map((r) => [r.staffId, r.verifiedPubCount])
          );

          const statusCounts = new Map<UserStatus, number>([
            [UserStatus.ACTIVE, 0],
            [UserStatus.INVITED, 0],
            [UserStatus.INACTIVE, 0]
          ]);
          const facultyMap = new Map<
            string,
            { facultyId: string; name: string; code: string; isActive: boolean; staffCount: number }
          >();
          const deptMap = new Map<
            string,
            {
              departmentId: string;
              name: string;
              code: string;
              facultyId: string;
              facultyName: string;
              isActive: boolean;
              staffCount: number;
            }
          >();
          const rankMap = new Map<string, number>();
          const specStaffSets = new Map<string, { display: string; staffIds: Set<string> }>();

          const bucketCounts: Record<CompletenessBucketKey, number> = {
            "80_100": 0,
            "50_79": 0,
            below_50: 0
          };
          const missingSectionCounts = new Map<string, { label: string; count: number }>();

          let publiclyDiscoverableStaff = 0;
          let staffWithVerifiedPublications = 0;

          const qualificationInputs: Array<{ staffId: string; degrees: string[] }> = [];
          const staffExportRows: AdminStaffAnalyticsDto["staffExportRows"] = [];

          for (const staff of staffRecords) {
            statusCounts.set(staff.user.status, (statusCounts.get(staff.user.status) ?? 0) + 1);
            if (isStaffPubliclyDiscoverable({ isProfilePublic: staff.isProfilePublic, user: staff.user })) {
              publiclyDiscoverableStaff += 1;
            }

            const verifiedPubCount = verifiedCountMap.get(staff.id) ?? 0;
            if (verifiedPubCount > 0) {
              staffWithVerifiedPublications += 1;
            }

            const fac = staff.department.faculty;
            const existingFac = facultyMap.get(fac.id);
            if (existingFac) {
              existingFac.staffCount += 1;
            } else {
              facultyMap.set(fac.id, {
                facultyId: fac.id,
                name: fac.name,
                code: fac.code,
                isActive: fac.isActive,
                staffCount: 1
              });
            }

            const dept = staff.department;
            const existingDept = deptMap.get(dept.id);
            if (existingDept) {
              existingDept.staffCount += 1;
            } else {
              deptMap.set(dept.id, {
                departmentId: dept.id,
                name: dept.name,
                code: dept.code,
                facultyId: fac.id,
                facultyName: fac.name,
                isActive: dept.isActive && fac.isActive,
                staffCount: 1
              });
            }

            rankMap.set(staff.academicRank, (rankMap.get(staff.academicRank) ?? 0) + 1);

            for (const rawSpec of staff.specializations) {
              const cleaned = rawSpec.trim().replace(/\s+/g, " ");
              if (!cleaned) continue;
              const key = cleaned.toLowerCase();
              let entry = specStaffSets.get(key);
              if (!entry) {
                entry = { display: cleaned, staffIds: new Set<string>() };
                specStaffSets.set(key, entry);
              }
              entry.staffIds.add(staff.id);
            }

            const degrees = staff.qualifications.map((q) => q.degree);
            qualificationInputs.push({ staffId: staff.id, degrees });

            const completeness = calculateProfileCompleteness({
              photoKey: staff.photoUrl,
              biography: staff.biography,
              specializationCount: staff.specializations.length,
              qualificationCount: degrees.length,
              teachingInterestCount: staff.teachingInterests.length,
              courseCount: staff._count.coursesTaught,
              experienceCount: staff._count.experiences,
              manualResearchInterestCount: staff.interests.length,
              orcid: staff.orcid,
              googleScholarUrl: staff.scholarUrl,
              websiteUrl: staff.websiteUrl
            });

            const bucket = classifyCompletenessBucket(completeness.score);
            bucketCounts[bucket] += 1;

            for (const sec of completeness.sections) {
              const existingMissing = missingSectionCounts.get(sec.key);
              if (!existingMissing) {
                missingSectionCounts.set(sec.key, {
                  label: sec.label,
                  count: sec.completed ? 0 : 1
                });
              } else if (!sec.completed) {
                existingMissing.count += 1;
              }
            }

            // Highest qualification for export row
            let highestLabel = getQualificationCategoryLabel("NONE_RECORDED");
            if (degrees.length > 0) {
              const singleSummary = computeHighestQualificationSummary([
                { staffId: staff.id, degrees }
              ]);
              const matched = singleSummary.distribution.find((d) => d.staffCount > 0);
              if (matched) highestLabel = matched.label;
              else highestLabel = getQualificationCategoryLabel(classifyQualificationDegree(degrees[0]!));
            }

            staffExportRows.push({
              staffCode: staff.staffCode,
              displayName: buildStaffDisplayName({
                academicTitle: staff.academicTitle,
                firstName: staff.firstName,
                middleName: staff.middleName,
                lastName: staff.lastName
              }),
              academicRank: staff.academicRank,
              facultyName: fac.name,
              departmentName: dept.name,
              accountStatus: staff.user.status,
              isProfilePublic: staff.isProfilePublic,
              completenessScore: completeness.score,
              highestQualificationCategory: highestLabel,
              verifiedPublicationCount: verifiedPubCount
            });
          }

          const totalAcademicStaff = staffRecords.length;
          const activeAcademicStaff = statusCounts.get(UserStatus.ACTIVE) ?? 0;
          const invitedAcademicStaff = statusCounts.get(UserStatus.INVITED) ?? 0;
          const inactiveAcademicStaff = statusCounts.get(UserStatus.INACTIVE) ?? 0;

          const qualifications = computeHighestQualificationSummary(qualificationInputs);

          const specializations = Array.from(specStaffSets.values())
            .map((entry) => ({
              specialization: entry.display,
              staffCount: entry.staffIds.size
            }))
            .sort(
              (a, b) =>
                b.staffCount - a.staffCount || a.specialization.localeCompare(b.specialization)
            );

          const orderedRanks: Array<{ rank: string; count: number }> = ACADEMIC_RANKS.filter(
            (r) => (rankMap.get(r) ?? 0) > 0
          ).map((rank) => ({
            rank,
            count: rankMap.get(rank) ?? 0
          }));
          for (const [rank, count] of rankMap.entries()) {
            if (!ACADEMIC_RANKS.includes(rank as (typeof ACADEMIC_RANKS)[number])) {
              orderedRanks.push({ rank, count });
            }
          }

          return {
            scope: {
              facultyId: query.facultyId ?? null,
              departmentId: query.departmentId ?? null,
              rank: query.rank ?? null,
              accountStatus: query.accountStatus,
              dateFilterApplied: false
            },
            summary: {
              totalAcademicStaff,
              activeAcademicStaff,
              invitedAcademicStaff,
              inactiveAcademicStaff,
              publiclyDiscoverableStaff,
              staffWithVerifiedPublications,
              staffWithZeroVerifiedPublications: Math.max(
                0,
                totalAcademicStaff - staffWithVerifiedPublications
              )
            },
            byAccountStatus: (
              [UserStatus.ACTIVE, UserStatus.INVITED, UserStatus.INACTIVE] as const
            ).map((status) => ({
              status,
              count: statusCounts.get(status) ?? 0
            })),
            byFaculty: Array.from(facultyMap.values()).sort(
              (a, b) => b.staffCount - a.staffCount || a.name.localeCompare(b.name)
            ),
            byDepartment: Array.from(deptMap.values()).sort(
              (a, b) => b.staffCount - a.staffCount || a.name.localeCompare(b.name)
            ),
            byRank: orderedRanks,
            qualifications,
            specializations,
            profileCompleteness: {
              thresholdPercent: PROFILE_COMPLETENESS_BUCKET_THRESHOLD,
              buckets: (["80_100", "50_79", "below_50"] as const).map((key) => ({
                key,
                label: COMPLETENESS_BUCKET_LABELS[key],
                count: bucketCounts[key]
              })),
              missingSections: Array.from(missingSectionCounts.entries())
                .map(([key, info]) => ({
                  key: key as AdminStaffAnalyticsDto["profileCompleteness"]["missingSections"][number]["key"],
                  label: info.label,
                  missingStaffCount: info.count
                }))
                .sort(
                  (a, b) =>
                    b.missingStaffCount - a.missingStaffCount || a.label.localeCompare(b.label)
                )
            },
            staffExportRows,
            metadata: buildMetadata({ specializationCountsMayOverlap: true })
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
      );
    },

    async getAdminResearchAnalytics(
      query: AdminResearchAnalyticsQuery
    ): Promise<AdminResearchAnalyticsDto> {
      const now = new Date();

      return prisma.$transaction(
        async (tx) => {
          await assertOrganizationalCompatibility(tx, query.facultyId, query.departmentId);

          const isCustomRange = query.startYear !== undefined || query.endYear !== undefined;
          const prelimBounds = isCustomRange
            ? resolvePublicationYearBounds(query, [], now)
            : null;

          const effectiveFilters = {
            startYear: prelimBounds?.filterStartYear,
            endYear: prelimBounds?.filterEndYear,
            facultyId: query.facultyId,
            departmentId: query.departmentId,
            rank: query.rank,
            publicationType: query.publicationType,
            researchAreaId: query.researchAreaId
          };

          const pubWhereSql = buildResearchPublicationWhereSql(effectiveFilters);
          const staffWhereSql = buildStaffWhereSql({
            facultyId: query.facultyId,
            departmentId: query.departmentId,
            rank: query.rank,
            accountStatus: "all"
          });

          const [
            pubSummaryRows,
            trendRows,
            typeRows,
            facultyParticipationRows,
            departmentParticipationRows,
            scopedStaffCountRows,
            scopedStaffWithPubsRows,
            exportBaseRows
          ] = await Promise.all([
            tx.$queryRaw<
              Array<{
                uniqueVerifiedPublications: number;
                internalAuthorshipContributions: number;
                classifiedPublications: number;
              }>
            >(Prisma.sql`
              SELECT
                COUNT(DISTINCT p."id")::int AS "uniqueVerifiedPublications",
                (
                  SELECT COUNT(*)::int
                  FROM "publication_authors" pa_c
                  INNER JOIN "academic_staff" s_c ON s_c."id" = pa_c."staff_id"
                  INNER JOIN "users" u_c ON u_c."id" = s_c."user_id"
                  WHERE pa_c."publication_id" IN (SELECT p."id" FROM "publications" p WHERE ${pubWhereSql})
                    AND u_c."role" = 'STAFF'::"Role"
                ) AS "internalAuthorshipContributions",
                COUNT(DISTINCT pra_c."publication_id")::int AS "classifiedPublications"
              FROM "publications" p
              LEFT JOIN "publication_research_areas" pra_c
                ON pra_c."publication_id" = p."id" AND pra_c."is_confirmed" = TRUE
              WHERE ${pubWhereSql}
            `),
            tx.$queryRaw<Array<{ year: number; count: number }>>(Prisma.sql`
              SELECT p."year"::int AS "year", COUNT(DISTINCT p."id")::int AS "count"
              FROM "publications" p
              WHERE ${pubWhereSql} AND p."year" IS NOT NULL
              GROUP BY p."year"
              ORDER BY p."year" ASC
            `),
            tx.$queryRaw<Array<{ type: PublicationType; count: number }>>(Prisma.sql`
              SELECT p."type", COUNT(DISTINCT p."id")::int AS "count"
              FROM "publications" p
              WHERE ${pubWhereSql}
              GROUP BY p."type"
              ORDER BY COUNT(DISTINCT p."id") DESC, p."type" ASC
            `),
            tx.$queryRaw<
              Array<{
                facultyId: string;
                name: string;
                code: string;
                isActive: boolean;
                publicationCount: number;
              }>
            >(Prisma.sql`
              SELECT
                f."id" AS "facultyId",
                f."name",
                f."code",
                f."is_active" AS "isActive",
                COUNT(DISTINCT p."id")::int AS "publicationCount"
              FROM "publications" p
              INNER JOIN "publication_authors" pa ON pa."publication_id" = p."id"
              INNER JOIN "academic_staff" s ON s."id" = pa."staff_id"
              INNER JOIN "users" u ON u."id" = s."user_id"
              INNER JOIN "departments" d ON d."id" = s."department_id"
              INNER JOIN "faculties" f ON f."id" = d."faculty_id"
              WHERE ${pubWhereSql}
                AND u."role" = 'STAFF'::"Role"
              GROUP BY f."id", f."name", f."code", f."is_active"
              ORDER BY COUNT(DISTINCT p."id") DESC, f."name" ASC
            `),
            tx.$queryRaw<
              Array<{
                departmentId: string;
                name: string;
                code: string;
                facultyId: string;
                facultyName: string;
                isActive: boolean;
                publicationCount: number;
              }>
            >(Prisma.sql`
              SELECT
                d."id" AS "departmentId",
                d."name",
                d."code",
                f."id" AS "facultyId",
                f."name" AS "facultyName",
                (d."is_active" AND f."is_active") AS "isActive",
                COUNT(DISTINCT p."id")::int AS "publicationCount"
              FROM "publications" p
              INNER JOIN "publication_authors" pa ON pa."publication_id" = p."id"
              INNER JOIN "academic_staff" s ON s."id" = pa."staff_id"
              INNER JOIN "users" u ON u."id" = s."user_id"
              INNER JOIN "departments" d ON d."id" = s."department_id"
              INNER JOIN "faculties" f ON f."id" = d."faculty_id"
              WHERE ${pubWhereSql}
                AND u."role" = 'STAFF'::"Role"
              GROUP BY d."id", d."name", d."code", f."id", f."name", d."is_active", f."is_active"
              ORDER BY COUNT(DISTINCT p."id") DESC, d."name" ASC
            `),
            tx.$queryRaw<Array<{ total: number }>>(Prisma.sql`
              SELECT COUNT(s."id")::int AS "total"
              FROM "academic_staff" s
              INNER JOIN "users" u ON u."id" = s."user_id"
              INNER JOIN "departments" d ON d."id" = s."department_id"
              WHERE ${staffWhereSql}
            `),
            tx.$queryRaw<Array<{ withPubs: number }>>(Prisma.sql`
              SELECT COUNT(DISTINCT s."id")::int AS "withPubs"
              FROM "academic_staff" s
              INNER JOIN "users" u ON u."id" = s."user_id"
              INNER JOIN "departments" d ON d."id" = s."department_id"
              INNER JOIN "publication_authors" pa ON pa."staff_id" = s."id"
              INNER JOIN "publications" p ON p."id" = pa."publication_id"
              WHERE ${staffWhereSql}
                AND ${pubWhereSql}
            `),
            tx.$queryRaw<
              Array<{
                publicationId: string;
                title: string;
                type: PublicationType;
                year: number | null;
                venue: string | null;
                doi: string | null;
                verifiedAt: Date | null;
                internalAuthorCount: number;
                externalAuthorCount: number;
                facultiesRepresented: string[];
                departmentsRepresented: string[];
                confirmedResearchAreas: string[];
              }>
            >(Prisma.sql`
              SELECT
                p."id" AS "publicationId",
                p."title",
                p."type",
                p."year"::int AS "year",
                p."venue",
                p."doi",
                p."verified_at" AS "verifiedAt",
                COALESCE((
                  SELECT COUNT(*)::int
                  FROM "publication_authors" pa_in
                  INNER JOIN "academic_staff" s_in ON s_in."id" = pa_in."staff_id"
                  INNER JOIN "users" u_in ON u_in."id" = s_in."user_id"
                  WHERE pa_in."publication_id" = p."id" AND u_in."role" = 'STAFF'::"Role"
                ), 0) AS "internalAuthorCount",
                COALESCE((
                  SELECT COUNT(*)::int
                  FROM "publication_authors" pa_ex
                  WHERE pa_ex."publication_id" = p."id" AND pa_ex."staff_id" IS NULL
                ), 0) AS "externalAuthorCount",
                COALESCE(ARRAY(
                  SELECT DISTINCT f_in."name"
                  FROM "publication_authors" pa_f2
                  INNER JOIN "academic_staff" s_f2 ON s_f2."id" = pa_f2."staff_id"
                  INNER JOIN "users" u_f2 ON u_f2."id" = s_f2."user_id"
                  INNER JOIN "departments" d_f2 ON d_f2."id" = s_f2."department_id"
                  INNER JOIN "faculties" f_in ON f_in."id" = d_f2."faculty_id"
                  WHERE pa_f2."publication_id" = p."id" AND u_f2."role" = 'STAFF'::"Role"
                  ORDER BY f_in."name" ASC
                ), ARRAY[]::text[]) AS "facultiesRepresented",
                COALESCE(ARRAY(
                  SELECT DISTINCT d_in."name"
                  FROM "publication_authors" pa_d2
                  INNER JOIN "academic_staff" s_d2 ON s_d2."id" = pa_d2."staff_id"
                  INNER JOIN "users" u_d2 ON u_d2."id" = s_d2."user_id"
                  INNER JOIN "departments" d_in ON d_in."id" = s_d2."department_id"
                  WHERE pa_d2."publication_id" = p."id" AND u_d2."role" = 'STAFF'::"Role"
                  ORDER BY d_in."name" ASC
                ), ARRAY[]::text[]) AS "departmentsRepresented",
                COALESCE(ARRAY(
                  SELECT DISTINCT ra."name"
                  FROM "publication_research_areas" pra_n
                  INNER JOIN "research_areas" ra ON ra."id" = pra_n."area_id"
                  WHERE pra_n."publication_id" = p."id" AND pra_n."is_confirmed" = TRUE
                  ORDER BY ra."name" ASC
                ), ARRAY[]::text[]) AS "confirmedResearchAreas"
              FROM "publications" p
              WHERE ${pubWhereSql}
              ORDER BY p."year" DESC NULLS LAST, p."verified_at" DESC NULLS LAST, p."title" ASC
            `)
          ]);

          const summaryRow = pubSummaryRows[0] ?? {
            uniqueVerifiedPublications: 0,
            internalAuthorshipContributions: 0,
            classifiedPublications: 0
          };
          const scopedStaffCount = scopedStaffCountRows[0]?.total ?? 0;
          const scopedStaffWithVerifiedPublications = Math.min(
            scopedStaffCount,
            scopedStaffWithPubsRows[0]?.withPubs ?? 0
          );

          const observedYears = trendRows.map((r) => r.year);
          const resolvedBounds = resolvePublicationYearBounds(query, observedYears, now);
          const trendCounts = new Map<number, number>(trendRows.map((r) => [r.year, r.count]));

          return {
            scope: {
              startYear: resolvedBounds.trendStartYear,
              endYear: resolvedBounds.trendEndYear,
              isCustomYearRange: resolvedBounds.isCustomYearRange,
              facultyId: query.facultyId ?? null,
              departmentId: query.departmentId ?? null,
              rank: query.rank ?? null,
              publicationType: query.publicationType ?? null,
              researchAreaId: query.researchAreaId ?? null,
              publicationStatus: "VERIFIED"
            },
            summary: {
              uniqueVerifiedPublications: summaryRow.uniqueVerifiedPublications,
              internalAuthorshipContributions: summaryRow.internalAuthorshipContributions,
              classifiedPublications: summaryRow.classifiedPublications,
              classificationCoverage: computeClassificationCoverage(
                summaryRow.classifiedPublications,
                summaryRow.uniqueVerifiedPublications
              ),
              scopedStaffCount,
              scopedStaffWithVerifiedPublications,
              scopedStaffWithZeroVerifiedPublications: Math.max(
                0,
                scopedStaffCount - scopedStaffWithVerifiedPublications
              )
            },
            annualTrend: fillAnnualTrendSeries(
              trendCounts,
              resolvedBounds.trendStartYear,
              resolvedBounds.trendEndYear
            ),
            publicationTypes: typeRows,
            facultyParticipation: facultyParticipationRows,
            departmentParticipation: departmentParticipationRows,
            publicationExportRows: exportBaseRows.map((row) => ({
              publicationId: row.publicationId,
              title: row.title,
              type: row.type,
              year: row.year,
              venue: row.venue,
              doi: row.doi,
              verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
              internalAuthorCount: row.internalAuthorCount,
              externalAuthorCount: row.externalAuthorCount,
              facultiesRepresented: row.facultiesRepresented,
              departmentsRepresented: row.departmentsRepresented,
              confirmedResearchAreas: row.confirmedResearchAreas
            })),
            metadata: buildMetadata({
              researchAreaCountsMayOverlap: true,
              organizationalCountsMayOverlap: true
            })
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
      );
    },

    async getAdminResearchAreasAnalytics(
      query: AdminResearchAnalyticsQuery
    ): Promise<AdminResearchAreasAnalyticsDto> {
      const now = new Date();

      return prisma.$transaction(
        async (tx) => {
          await assertOrganizationalCompatibility(tx, query.facultyId, query.departmentId);

          const isCustomRange = query.startYear !== undefined || query.endYear !== undefined;
          const prelimBounds = isCustomRange
            ? resolvePublicationYearBounds(query, [], now)
            : null;

          const effectiveFilters = {
            startYear: prelimBounds?.filterStartYear,
            endYear: prelimBounds?.filterEndYear,
            facultyId: query.facultyId,
            departmentId: query.departmentId,
            rank: query.rank,
            publicationType: query.publicationType
          };
          const pubWhereSql = buildResearchPublicationWhereSql(effectiveFilters);

          const [
            summaryRows,
            distributionRows,
            areaYearRows,
            facultyAreaRows,
            activeTaxonomyAreas
          ] = await Promise.all([
            tx.$queryRaw<
              Array<{
                uniqueVerifiedPublications: number;
                classifiedPublications: number;
                totalConfirmedAssignments: number;
              }>
            >(Prisma.sql`
              SELECT
                COUNT(DISTINCT p."id")::int AS "uniqueVerifiedPublications",
                COUNT(DISTINCT pra."publication_id")::int AS "classifiedPublications",
                COUNT(DISTINCT (pra."publication_id" || ':' || pra."area_id"))
                  FILTER (WHERE pra."publication_id" IS NOT NULL)::int AS "totalConfirmedAssignments"
              FROM "publications" p
              LEFT JOIN "publication_research_areas" pra
                ON pra."publication_id" = p."id" AND pra."is_confirmed" = TRUE
              WHERE ${pubWhereSql}
            `),
            tx.$queryRaw<ResearchAreaCountDto[]>(Prisma.sql`
              SELECT
                ra."id" AS "areaId",
                ra."name",
                ra."slug",
                ra."is_active" AS "isActive",
                COUNT(DISTINCT p."id")::int AS "publicationCount"
              FROM "publications" p
              INNER JOIN "publication_research_areas" pra
                ON pra."publication_id" = p."id" AND pra."is_confirmed" = TRUE
              INNER JOIN "research_areas" ra ON ra."id" = pra."area_id"
              WHERE ${pubWhereSql}
              GROUP BY ra."id", ra."name", ra."slug", ra."is_active"
              ORDER BY COUNT(DISTINCT p."id") DESC, ra."name" ASC
            `),
            tx.$queryRaw<Array<{ areaId: string; year: number; count: number }>>(Prisma.sql`
              SELECT
                pra."area_id" AS "areaId",
                p."year"::int AS "year",
                COUNT(DISTINCT p."id")::int AS "count"
              FROM "publications" p
              INNER JOIN "publication_research_areas" pra
                ON pra."publication_id" = p."id" AND pra."is_confirmed" = TRUE
              WHERE ${pubWhereSql}
                AND p."year" IS NOT NULL
              GROUP BY pra."area_id", p."year"
              ORDER BY p."year" ASC
            `),
            tx.$queryRaw<
              Array<{
                facultyId: string;
                facultyName: string;
                areaId: string;
                areaName: string;
                publicationCount: number;
              }>
            >(Prisma.sql`
              SELECT
                f."id" AS "facultyId",
                f."name" AS "facultyName",
                ra."id" AS "areaId",
                ra."name" AS "areaName",
                COUNT(DISTINCT p."id")::int AS "publicationCount"
              FROM "publications" p
              INNER JOIN "publication_research_areas" pra
                ON pra."publication_id" = p."id" AND pra."is_confirmed" = TRUE
              INNER JOIN "research_areas" ra ON ra."id" = pra."area_id"
              INNER JOIN "publication_authors" pa ON pa."publication_id" = p."id"
              INNER JOIN "academic_staff" s ON s."id" = pa."staff_id"
              INNER JOIN "users" u ON u."id" = s."user_id"
              INNER JOIN "departments" d ON d."id" = s."department_id"
              INNER JOIN "faculties" f ON f."id" = d."faculty_id"
              WHERE ${pubWhereSql}
                AND u."role" = 'STAFF'::"Role"
              GROUP BY f."id", f."name", ra."id", ra."name"
              ORDER BY f."name" ASC, COUNT(DISTINCT p."id") DESC, ra."name" ASC
            `),
            tx.researchArea.count({ where: { isActive: true } })
          ]);

          const summaryRow = summaryRows[0] ?? {
            uniqueVerifiedPublications: 0,
            classifiedPublications: 0,
            totalConfirmedAssignments: 0
          };
          const coverage = computeClassificationCoverage(
            summaryRow.classifiedPublications,
            summaryRow.uniqueVerifiedPublications
          );

          const observedYears = areaYearRows.map((r) => r.year);
          const bounds = resolvePublicationYearBounds(query, observedYears, now);
          const years: number[] = [];
          for (let y = bounds.trendStartYear; y <= bounds.trendEndYear; y += 1) {
            years.push(y);
          }

          const areaYearMap = new Map<string, Map<number, number>>();
          for (const row of areaYearRows) {
            let ym = areaYearMap.get(row.areaId);
            if (!ym) {
              ym = new Map<number, number>();
              areaYearMap.set(row.areaId, ym);
            }
            ym.set(row.year, row.count);
          }

          const topAreas = distributionRows
            .slice(0, ANALYTICS_TREND_TOP_AREAS_LIMIT)
            .map((area) => ({
              areaId: area.areaId,
              name: area.name,
              isActive: area.isActive,
              totalInWindow: area.publicationCount,
              series: fillAnnualTrendSeries(
                areaYearMap.get(area.areaId) ?? new Map<number, number>(),
                bounds.trendStartYear,
                bounds.trendEndYear
              )
            }));

          const facultyBreakdownMap = new Map<
            string,
            {
              facultyId: string;
              facultyName: string;
              areas: Array<{ areaId: string; areaName: string; publicationCount: number }>;
            }
          >();
          for (const row of facultyAreaRows) {
            let fac = facultyBreakdownMap.get(row.facultyId);
            if (!fac) {
              fac = {
                facultyId: row.facultyId,
                facultyName: row.facultyName,
                areas: []
              };
              facultyBreakdownMap.set(row.facultyId, fac);
            }
            fac.areas.push({
              areaId: row.areaId,
              areaName: row.areaName,
              publicationCount: row.publicationCount
            });
          }

          return {
            scope: {
              startYear: bounds.trendStartYear,
              endYear: bounds.trendEndYear,
              isCustomYearRange: bounds.isCustomYearRange,
              facultyId: query.facultyId ?? null,
              departmentId: query.departmentId ?? null,
              rank: query.rank ?? null,
              publicationType: query.publicationType ?? null,
              publicationStatus: "VERIFIED"
            },
            summary: {
              uniqueVerifiedPublications: summaryRow.uniqueVerifiedPublications,
              classifiedPublications: coverage.classifiedPublications,
              unclassifiedPublications: coverage.unclassifiedPublications,
              classificationCoverage: coverage,
              totalConfirmedAssignments: summaryRow.totalConfirmedAssignments,
              activeTaxonomyAreas
            },
            distribution: distributionRows,
            annualAreaTrends: {
              years,
              topAreas,
              additionalAreaCount: Math.max(
                0,
                distributionRows.length - ANALYTICS_TREND_TOP_AREAS_LIMIT
              )
            },
            facultyBreakdown: Array.from(facultyBreakdownMap.values()),
            metadata: buildMetadata({
              researchAreaCountsMayOverlap: true,
              organizationalCountsMayOverlap: true
            })
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
      );
    },

    async getAdminCollaborationAnalytics(
      query: AdminResearchAnalyticsQuery
    ): Promise<AdminCollaborationAnalyticsDto> {
      const now = new Date();

      return prisma.$transaction(
        async (tx) => {
          await assertOrganizationalCompatibility(tx, query.facultyId, query.departmentId);

          const isCustomRange = query.startYear !== undefined || query.endYear !== undefined;
          const prelimBounds = isCustomRange
            ? resolvePublicationYearBounds(query, [], now)
            : null;

          const effectiveFilters = {
            startYear: prelimBounds?.filterStartYear,
            endYear: prelimBounds?.filterEndYear,
            facultyId: query.facultyId,
            departmentId: query.departmentId,
            rank: query.rank,
            publicationType: query.publicationType,
            researchAreaId: query.researchAreaId
          };
          const pubWhereSql = buildResearchPublicationWhereSql(effectiveFilters);

          const [qualifyingPubs, authorRowsRaw] = await Promise.all([
            tx.$queryRaw<Array<{ id: string; year: number | null }>>(Prisma.sql`
              SELECT p."id", p."year"::int AS "year"
              FROM "publications" p
              WHERE ${pubWhereSql}
            `),
            tx.$queryRaw<
              Array<{
                publicationId: string;
                staffId: string;
                academicTitle: string | null;
                firstName: string;
                middleName: string | null;
                lastName: string;
                academicRank: string;
                departmentId: string;
                departmentName: string;
                facultyId: string;
                facultyName: string;
                isProfilePublic: boolean;
                userRole: Role;
                userStatus: UserStatus;
              }>
            >(Prisma.sql`
              SELECT
                p."id" AS "publicationId",
                s."id" AS "staffId",
                s."academic_title" AS "academicTitle",
                s."first_name" AS "firstName",
                s."middle_name" AS "middleName",
                s."last_name" AS "lastName",
                s."academic_rank" AS "academicRank",
                d."id" AS "departmentId",
                d."name" AS "departmentName",
                f."id" AS "facultyId",
                f."name" AS "facultyName",
                s."is_profile_public" AS "isProfilePublic",
                u."role" AS "userRole",
                u."status" AS "userStatus"
              FROM "publications" p
              INNER JOIN "publication_authors" pa ON pa."publication_id" = p."id"
              INNER JOIN "academic_staff" s ON s."id" = pa."staff_id"
              INNER JOIN "users" u ON u."id" = s."user_id"
              INNER JOIN "departments" d ON d."id" = s."department_id"
              INNER JOIN "faculties" f ON f."id" = d."faculty_id"
              WHERE ${pubWhereSql}
                AND u."role" = 'STAFF'::"Role"
            `)
          ]);

          const observedYears = qualifyingPubs
            .map((p) => p.year)
            .filter((y): y is number => typeof y === "number");
          const bounds = resolvePublicationYearBounds(query, observedYears, now);

          const normalizedAuthorRows: VerifiedInternalAuthorRow[] = authorRowsRaw.map((r) => ({
            publicationId: r.publicationId,
            staffId: r.staffId,
            displayName: buildStaffDisplayName({
              academicTitle: r.academicTitle,
              firstName: r.firstName,
              middleName: r.middleName,
              lastName: r.lastName
            }),
            academicRank: r.academicRank,
            departmentId: r.departmentId,
            departmentName: r.departmentName,
            facultyId: r.facultyId,
            facultyName: r.facultyName,
            isPubliclyDiscoverable: isStaffPubliclyDiscoverable({
              isProfilePublic: r.isProfilePublic,
              user: { role: r.userRole, status: r.userStatus }
            })
          }));

          const coAuthorship = summarizeInstitutionalCoAuthorship(normalizedAuthorRows);

          return {
            scope: {
              startYear: bounds.trendStartYear,
              endYear: bounds.trendEndYear,
              isCustomYearRange: bounds.isCustomYearRange,
              facultyId: query.facultyId ?? null,
              departmentId: query.departmentId ?? null,
              rank: query.rank ?? null,
              publicationType: query.publicationType ?? null,
              researchAreaId: query.researchAreaId ?? null,
              publicationStatus: "VERIFIED",
              participantScope: "ALL_INTERNAL_AUTHORS_IN_QUALIFYING_PUBLICATIONS"
            },
            summary: {
              uniqueQualifyingPublications: qualifyingPubs.length,
              multiInternalAuthorPublications: coAuthorship.multiInternalAuthorPublications,
              distinctCoAuthorPairs: coAuthorship.distinctCoAuthorPairs,
              crossDepartmentPublications: coAuthorship.crossDepartmentPublications,
              crossFacultyPublications: coAuthorship.crossFacultyPublications,
              distinctParticipatingStaff: coAuthorship.distinctParticipatingStaff
            },
            topCoAuthorPairs: coAuthorship.topPairs,
            topPairsTotal: coAuthorship.topPairsTotal,
            topPairsTruncated: coAuthorship.topPairsTruncated,
            crossDepartmentUnitPairs: coAuthorship.crossDepartmentUnitPairs,
            crossFacultyUnitPairs: coAuthorship.crossFacultyUnitPairs,
            metadata: buildMetadata({ organizationalCountsMayOverlap: true })
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
      );
    },

    async getAdminIntelligenceCoverage(): Promise<AdminIntelligenceCoverageDto> {
      const configuredModel = env.INTELLIGENCE_MODEL_ID;
      const configuredRepVersion = INTELLIGENCE_REPRESENTATION_VERSION;
      const configuredDimensions = INTELLIGENCE_EMBEDDING_DIMENSION;

      return prisma.$transaction(
        async (tx) => {
          let activeRevision = env.INTELLIGENCE_MODEL_REVISION ?? null;
          if (!activeRevision) {
            const latestReady = await tx.researchEmbedding.findFirst({
              where: {
                model: configuredModel,
                representationVersion: configuredRepVersion,
                dimensions: configuredDimensions,
                status: EmbeddingStatus.READY
              },
              orderBy: [{ generatedAt: "desc" }, { updatedAt: "desc" }],
              select: { modelRevision: true }
            });
            activeRevision = latestReady?.modelRevision ?? null;
          }

          const revisionSql = activeRevision
            ? Prisma.sql`AND re."model_revision" = ${activeRevision}`
            : Prisma.empty;
          const areaRevisionSql = activeRevision
            ? Prisma.sql`AND rae."model_revision" = ${activeRevision}`
            : Prisma.empty;

          const [
            eligiblePublicStaffCount,
            eligibleVerifiedPublicationsCount,
            activeResearchAreasCount,
            currentStaffEmbeddingCounts,
            currentPubEmbeddingRows,
            currentAreaEmbeddingRows,
            allStaffAndPubEmbeddings,
            allAreaEmbeddings,
            jobGroups,
            verifiedPubRunGroups,
            classifiedVerifiedRows
          ] = await Promise.all([
            tx.academicStaff.count({
              where: {
                isProfilePublic: true,
                user: { role: Role.STAFF, status: UserStatus.ACTIVE }
              }
            }),
            tx.publication.count({ where: { status: PublicationStatus.VERIFIED } }),
            tx.researchArea.count({ where: { isActive: true } }),
            tx.$queryRaw<Array<{ sourceType: EmbeddingSourceType; count: number }>>(Prisma.sql`
              SELECT
                re."source_type" AS "sourceType",
                COUNT(DISTINCT re."staff_id")::int AS "count"
              FROM "research_embeddings" re
              INNER JOIN "academic_staff" s ON s."id" = re."staff_id"
              INNER JOIN "users" u ON u."id" = s."user_id"
              WHERE re."source_type" IN (
                'ACADEMIC_PROFILE'::"EmbeddingSourceType",
                'STAFF_RESEARCH_EXPERTISE'::"EmbeddingSourceType"
              )
                AND re."status" = 'READY'::"EmbeddingStatus"
                AND re."vector" IS NOT NULL
                AND re."model" = ${configuredModel}
                AND re."representation_version" = ${configuredRepVersion}
                AND re."dimensions" = ${configuredDimensions}
                ${revisionSql}
                AND s."is_profile_public" = TRUE
                AND u."role" = 'STAFF'::"Role"
                AND u."status" = 'ACTIVE'::"UserStatus"
              GROUP BY re."source_type"
            `),
            tx.$queryRaw<Array<{ count: number }>>(Prisma.sql`
              SELECT COUNT(DISTINCT re."publication_id")::int AS "count"
              FROM "research_embeddings" re
              INNER JOIN "publications" p ON p."id" = re."publication_id"
              WHERE re."source_type" = 'PUBLICATION'::"EmbeddingSourceType"
                AND re."status" = 'READY'::"EmbeddingStatus"
                AND re."vector" IS NOT NULL
                AND re."model" = ${configuredModel}
                AND re."representation_version" = ${configuredRepVersion}
                AND re."dimensions" = ${configuredDimensions}
                ${revisionSql}
                AND p."status" = 'VERIFIED'::"PublicationStatus"
            `),
            tx.$queryRaw<Array<{ count: number }>>(Prisma.sql`
              SELECT COUNT(DISTINCT rae."area_id")::int AS "count"
              FROM "research_area_embeddings" rae
              INNER JOIN "research_areas" ra ON ra."id" = rae."area_id"
              WHERE ra."is_active" = TRUE
                AND rae."status" = 'READY'::"EmbeddingStatus"
                AND rae."vector" IS NOT NULL
                AND rae."model" = ${configuredModel}
                AND rae."representation_version" = ${configuredRepVersion}
                AND rae."dimensions" = ${configuredDimensions}
                ${areaRevisionSql}
            `),
            tx.researchEmbedding.findMany({
              select: {
                status: true,
                model: true,
                modelRevision: true,
                representationVersion: true,
                dimensions: true
              }
            }),
            tx.researchAreaEmbedding.findMany({
              select: {
                status: true,
                model: true,
                modelRevision: true,
                representationVersion: true,
                dimensions: true
              }
            }),
            tx.intelligenceJob.groupBy({
              by: ["status"],
              _count: { _all: true }
            }),
            tx.publicationClassificationRun.groupBy({
              by: ["status"],
              where: { publication: { status: PublicationStatus.VERIFIED } },
              _count: { _all: true }
            }),
            tx.$queryRaw<Array<{ count: number }>>(Prisma.sql`
              SELECT COUNT(DISTINCT pra."publication_id")::int AS "count"
              FROM "publication_research_areas" pra
              INNER JOIN "publications" p ON p."id" = pra."publication_id"
              WHERE p."status" = 'VERIFIED'::"PublicationStatus"
                AND pra."is_confirmed" = TRUE
            `)
          ]);

          let staleRepresentations = 0;
          let failedRepresentations = 0;
          let pendingRepresentations = 0;
          let incompatibleRepresentations = 0;
          let ineligibleRepresentations = 0;

          for (const row of [...allStaffAndPubEmbeddings, ...allAreaEmbeddings]) {
            if (row.status === EmbeddingStatus.INELIGIBLE) {
              ineligibleRepresentations += 1;
              continue;
            }
            if (row.status === EmbeddingStatus.STALE) {
              staleRepresentations += 1;
              continue;
            }
            if (row.status === EmbeddingStatus.FAILED) {
              failedRepresentations += 1;
              continue;
            }
            if (row.status === EmbeddingStatus.PENDING || row.status === EmbeddingStatus.PROCESSING) {
              pendingRepresentations += 1;
              continue;
            }
            const isCompatible =
              row.model === configuredModel &&
              (!activeRevision || row.modelRevision === activeRevision) &&
              row.representationVersion === configuredRepVersion &&
              row.dimensions === configuredDimensions;
            if (!isCompatible) {
              incompatibleRepresentations += 1;
            }
          }

          const staffEmbMap = new Map(
            currentStaffEmbeddingCounts.map((r) => [r.sourceType, r.count])
          );
          const staffWithAcademicProfileEmbedding = Math.min(
            eligiblePublicStaffCount,
            staffEmbMap.get(EmbeddingSourceType.ACADEMIC_PROFILE) ?? 0
          );
          const staffWithResearchExpertiseEmbedding = Math.min(
            eligiblePublicStaffCount,
            staffEmbMap.get(EmbeddingSourceType.STAFF_RESEARCH_EXPERTISE) ?? 0
          );
          const publicationsWithCurrentEmbedding = Math.min(
            eligibleVerifiedPublicationsCount,
            currentPubEmbeddingRows[0]?.count ?? 0
          );
          const researchAreasWithCurrentEmbedding = Math.min(
            activeResearchAreasCount,
            currentAreaEmbeddingRows[0]?.count ?? 0
          );

          const ratio = (num: number, den: number) =>
            den > 0 ? Number((Math.min(den, num) / den).toFixed(4)) : null;

          const jobMap = new Map(jobGroups.map((g) => [g.status, g._count._all]));
          const runMap = new Map(verifiedPubRunGroups.map((g) => [g.status, g._count._all]));
          const publicationsWithConfirmedAreas = classifiedVerifiedRows[0]?.count ?? 0;

          return {
            source: "POSTGRESQL_STORED_METADATA",
            compatibleTarget: {
              model: configuredModel,
              modelRevision: activeRevision,
              representationVersion: configuredRepVersion,
              dimensions: configuredDimensions
            },
            embeddings: {
              eligiblePublicStaffCount,
              staffWithAcademicProfileEmbedding,
              academicProfileCoverageRatio: ratio(
                staffWithAcademicProfileEmbedding,
                eligiblePublicStaffCount
              ),
              staffWithResearchExpertiseEmbedding,
              researchExpertiseCoverageRatio: ratio(
                staffWithResearchExpertiseEmbedding,
                eligiblePublicStaffCount
              ),
              eligibleVerifiedPublicationsCount,
              publicationsWithCurrentEmbedding,
              publicationEmbeddingCoverageRatio: ratio(
                publicationsWithCurrentEmbedding,
                eligibleVerifiedPublicationsCount
              ),
              activeResearchAreasCount,
              researchAreasWithCurrentEmbedding,
              researchAreaCoverageRatio: ratio(
                researchAreasWithCurrentEmbedding,
                activeResearchAreasCount
              ),
              staleRepresentations,
              failedRepresentations,
              pendingRepresentations,
              incompatibleRepresentations,
              ineligibleRepresentations
            },
            jobs: {
              pending: jobMap.get(IntelligenceJobStatus.PENDING) ?? 0,
              processing: jobMap.get(IntelligenceJobStatus.PROCESSING) ?? 0,
              completed: jobMap.get(IntelligenceJobStatus.COMPLETED) ?? 0,
              failed: jobMap.get(IntelligenceJobStatus.FAILED) ?? 0,
              cancelled: jobMap.get(IntelligenceJobStatus.CANCELLED) ?? 0
            },
            classification: {
              verifiedPublicationsCount: eligibleVerifiedPublicationsCount,
              publicationsWithConfirmedAreas,
              confirmedClassificationCoverageRatio: ratio(
                publicationsWithConfirmedAreas,
                eligibleVerifiedPublicationsCount
              ),
              runsAwaitingReview: runMap.get(ClassificationRunStatus.AWAITING_REVIEW) ?? 0,
              runsConfirmed: runMap.get(ClassificationRunStatus.CONFIRMED) ?? 0,
              runsNoMatch: runMap.get(ClassificationRunStatus.NO_MATCH) ?? 0,
              runsFailed: runMap.get(ClassificationRunStatus.FAILED) ?? 0,
              runsStale: runMap.get(ClassificationRunStatus.STALE) ?? 0,
              runsPendingOrProcessing:
                (runMap.get(ClassificationRunStatus.PENDING) ?? 0) +
                (runMap.get(ClassificationRunStatus.PROCESSING) ?? 0)
            },
            metadata: buildMetadata()
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
      );
    },

    async getAdminFilterOptions(): Promise<AdminAnalyticsFilterOptionsDto> {
      const now = new Date();
      const defaultWindow = getDefaultTrendWindow(now);

      const [faculties, departments, researchAreas, yearAgg] = await Promise.all([
        prisma.faculty.findMany({
          orderBy: [{ isActive: "desc" }, { name: "asc" }],
          select: { id: true, name: true, code: true, isActive: true }
        }),
        prisma.department.findMany({
          orderBy: [{ isActive: "desc" }, { name: "asc" }],
          select: { id: true, name: true, code: true, facultyId: true, isActive: true }
        }),
        prisma.researchArea.findMany({
          orderBy: [{ isActive: "desc" }, { name: "asc" }],
          select: { id: true, name: true, slug: true, isActive: true }
        }),
        prisma.publication.aggregate({
          where: { status: PublicationStatus.VERIFIED, year: { not: null } },
          _min: { year: true },
          _max: { year: true }
        })
      ]);

      return {
        yearBounds: {
          minYear: yearAgg._min.year ?? ANALYTICS_MIN_YEAR,
          maxYear: Math.max(yearAgg._max.year ?? now.getUTCFullYear(), now.getUTCFullYear()),
          defaultStartYear: defaultWindow.startYear,
          defaultEndYear: defaultWindow.endYear
        },
        faculties,
        departments,
        ranks: [...ACADEMIC_RANKS],
        publicationTypes: [
          PublicationType.JOURNAL_ARTICLE,
          PublicationType.CONFERENCE_PAPER,
          PublicationType.BOOK,
          PublicationType.BOOK_CHAPTER,
          PublicationType.OTHER
        ],
        researchAreas
      };
    }
  };
}
