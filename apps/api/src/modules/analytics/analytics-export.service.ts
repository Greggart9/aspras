import { ANALYTICS_ATTRIBUTION_MODE, ANALYTICS_EXPORT_MAX_ROWS } from "./analytics.constants";
import { buildCsvDocument } from "./analytics-aggregations";
import type { AdminAnalyticsExportQuery, StaffAnalyticsExportQuery } from "./analytics.schema";
import type { AnalyticsService } from "./analytics.service";

export interface CsvExportResult {
  filename: string;
  csv: string;
  rowCount: number;
  truncated: boolean;
}

const PUBLICATION_TYPE_DISPLAY: Record<string, string> = {
  JOURNAL_ARTICLE: "Journal article",
  CONFERENCE_PAPER: "Conference paper",
  BOOK: "Book",
  BOOK_CHAPTER: "Book chapter",
  OTHER: "Other"
};

function formatExportDateStamp(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function formatScopeYears(scope: {
  startYear: number;
  endYear: number;
  isCustomYearRange: boolean;
}): string {
  return scope.isCustomYearRange ? `${scope.startYear}-${scope.endYear}` : "All years";
}

function sanitizeFilenameSegment(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
}

function capRows<T>(rows: readonly T[]): { slice: T[]; truncated: boolean } {
  if (rows.length <= ANALYTICS_EXPORT_MAX_ROWS) {
    return { slice: [...rows], truncated: false };
  }
  return {
    slice: rows.slice(0, ANALYTICS_EXPORT_MAX_ROWS),
    truncated: true
  };
}

export function createAnalyticsExportService(
  analyticsService: AnalyticsService,
  clock: () => Date = () => new Date()
) {
  return {
    async exportStaffReport(
      userId: string,
      query: StaffAnalyticsExportQuery
    ): Promise<CsvExportResult> {
      const data = await analyticsService.getStaffAnalyticsFull(userId, {
        startYear: query.startYear,
        endYear: query.endYear
      });
      const stamp = formatExportDateStamp(clock());
      const safeType = sanitizeFilenameSegment(query.reportType);
      const filename = `aspras-staff-${safeType}-${stamp}.csv`;

      if (query.reportType === "verified_publications") {
        const { slice, truncated } = capRows(data.verifiedPublicationExportRows);
        const csv = buildCsvDocument(
          [
            "Publication ID",
            "Title",
            "Publication Type",
            "Publication Year",
            "Venue",
            "DOI",
            "Verified At (UTC)",
            "Internal Authors Count",
            "External Authors Count",
            "Confirmed Research Areas (May Overlap)",
            "Scope Years"
          ],
          slice.map((row) => [
            row.publicationId,
            row.title,
            PUBLICATION_TYPE_DISPLAY[row.type] ?? row.type,
            row.year,
            row.venue ?? "",
            row.doi ?? "",
            row.verifiedAt ?? "",
            row.internalAuthorCount,
            row.externalAuthorCount,
            row.confirmedResearchAreas.join("; "),
            formatScopeYears(data.scope)
          ])
        );
        return { filename, csv, rowCount: slice.length, truncated };
      }

      if (query.reportType === "research_areas") {
        const { slice, truncated } = capRows(data.confirmedResearchAreas);
        const csv = buildCsvDocument(
          [
            "Research Area",
            "Slug",
            "Category Status",
            "Distinct Verified Authored Publications (Overlapping)",
            "Scope Years",
            "Total Verified Authored Publications in Scope"
          ],
          slice.map((row) => [
            row.name,
            row.slug,
            row.isActive ? "Active" : "Archived",
            row.publicationCount,
            formatScopeYears(data.scope),
            data.summary.verifiedAuthoredPublications
          ])
        );
        return { filename, csv, rowCount: slice.length, truncated };
      }

      // coauthors
      const { slice, truncated } = capRows(data.coAuthors);
      const csv = buildCsvDocument(
        [
          "Co-Author Name",
          "Academic Rank",
          "Department",
          "Faculty",
          "Shared Verified Publications",
          "Cross-Department Co-Author",
          "Cross-Faculty Co-Author",
          "Public Profile Link Available",
          "Attribution Rule",
          "Scope Years"
        ],
        slice.map((row) => [
          row.displayName,
          row.academicRank,
          row.departmentName,
          row.facultyName,
          row.sharedPublications,
          row.isCrossDepartment ? "Yes" : "No",
          row.isCrossFaculty ? "Yes" : "No",
          row.publicProfileId ? "Yes" : "No",
          ANALYTICS_ATTRIBUTION_MODE,
          formatScopeYears(data.scope)
        ])
      );
      return { filename, csv, rowCount: slice.length, truncated };
    },

    async exportAdminReport(query: AdminAnalyticsExportQuery): Promise<CsvExportResult> {
      const stamp = formatExportDateStamp(clock());
      const safeType = sanitizeFilenameSegment(query.reportType);
      const filename = `aspras-institutional-${safeType}-${stamp}.csv`;

      if (query.reportType === "academic_staff_summary") {
        const data = await analyticsService.getAdminStaffAnalyticsFull({
          facultyId: query.facultyId,
          departmentId: query.departmentId,
          rank: query.rank,
          accountStatus: query.accountStatus
        });
        const { slice, truncated } = capRows(data.staffExportRows);
        const csv = buildCsvDocument(
          [
            "Staff Code",
            "Academic Staff Name",
            "Academic Rank",
            "Faculty",
            "Department",
            "Account Status",
            "Public Profile Visibility",
            "Profile Completeness (%)",
            "Highest Qualification Category",
            "Verified Authored Publications"
          ],
          slice.map((row) => [
            row.staffCode,
            row.displayName,
            row.academicRank,
            row.facultyName,
            row.departmentName,
            row.accountStatus,
            row.isProfilePublic ? "Public" : "Private",
            row.completenessScore,
            row.highestQualificationCategory,
            row.verifiedPublicationCount
          ])
        );
        return { filename, csv, rowCount: slice.length, truncated };
      }

      if (query.reportType === "verified_publications_summary") {
        const data = await analyticsService.getAdminResearchAnalyticsFull({
          startYear: query.startYear,
          endYear: query.endYear,
          facultyId: query.facultyId,
          departmentId: query.departmentId,
          rank: query.rank,
          publicationType: query.publicationType,
          researchAreaId: query.researchAreaId
        });
        const { slice, truncated } = capRows(data.publicationExportRows);
        const csv = buildCsvDocument(
          [
            "Publication ID",
            "Title",
            "Publication Type",
            "Publication Year",
            "Venue",
            "DOI",
            "Verified At (UTC)",
            "Internal Authors Count",
            "External Authors Count",
            "Current Participating Faculties",
            "Current Participating Departments",
            "Confirmed Research Areas",
            "Attribution Note"
          ],
          slice.map((row) => [
            row.publicationId,
            row.title,
            PUBLICATION_TYPE_DISPLAY[row.type] ?? row.type,
            row.year,
            row.venue ?? "",
            row.doi ?? "",
            row.verifiedAt ?? "",
            row.internalAuthorCount,
            row.externalAuthorCount,
            row.facultiesRepresented.join("; "),
            row.departmentsRepresented.join("; "),
            row.confirmedResearchAreas.join("; "),
            "Research participation is attributed using current recorded staff affiliations."
          ])
        );
        return { filename, csv, rowCount: slice.length, truncated };
      }

      if (query.reportType === "research_area_distribution") {
        const data = await analyticsService.getAdminResearchAreasAnalytics({
          startYear: query.startYear,
          endYear: query.endYear,
          facultyId: query.facultyId,
          departmentId: query.departmentId,
          rank: query.rank,
          publicationType: query.publicationType
        });
        const { slice, truncated } = capRows(data.distribution);
        const csv = buildCsvDocument(
          [
            "Research Area",
            "Slug",
            "Category Status",
            "Distinct Verified Publications (May Overlap)",
            "Scoped Unique Verified Publications",
            "Classification Coverage Ratio",
            "Scope Years"
          ],
          slice.map((row) => [
            row.name,
            row.slug,
            row.isActive ? "Active" : "Archived",
            row.publicationCount,
            data.summary.uniqueVerifiedPublications,
            data.summary.classificationCoverage.coverageRatio ?? "N/A",
            formatScopeYears(data.scope)
          ])
        );
        return { filename, csv, rowCount: slice.length, truncated };
      }

      if (query.reportType === "faculty_participation") {
        const data = await analyticsService.getAdminResearchAnalyticsFull({
          startYear: query.startYear,
          endYear: query.endYear,
          facultyId: query.facultyId,
          departmentId: query.departmentId,
          rank: query.rank,
          publicationType: query.publicationType,
          researchAreaId: query.researchAreaId
        });
        const { slice, truncated } = capRows(data.facultyParticipation);
        const csv = buildCsvDocument(
          [
            "Faculty Name",
            "Faculty Code",
            "Unit Status",
            "Verified Publication Participation (Distinct Publications per Faculty, May Overlap)",
            "Scoped Unique Institutional Publications",
            "Scope Years",
            "Attribution Note"
          ],
          slice.map((row) => [
            row.name,
            row.code,
            row.isActive ? "Active" : "Archived",
            row.publicationCount,
            data.summary.uniqueVerifiedPublications,
            formatScopeYears(data.scope),
            "Research participation is attributed using current recorded staff affiliations."
          ])
        );
        return { filename, csv, rowCount: slice.length, truncated };
      }

      if (query.reportType === "department_participation") {
        const data = await analyticsService.getAdminResearchAnalyticsFull({
          startYear: query.startYear,
          endYear: query.endYear,
          facultyId: query.facultyId,
          departmentId: query.departmentId,
          rank: query.rank,
          publicationType: query.publicationType,
          researchAreaId: query.researchAreaId
        });
        const { slice, truncated } = capRows(data.departmentParticipation);
        const csv = buildCsvDocument(
          [
            "Department Name",
            "Department Code",
            "Faculty Name",
            "Unit Status",
            "Verified Publication Participation (Distinct Publications per Department, May Overlap)",
            "Scoped Unique Institutional Publications",
            "Scope Years",
            "Attribution Note"
          ],
          slice.map((row) => [
            row.name,
            row.code,
            row.facultyName,
            row.isActive ? "Active" : "Archived",
            row.publicationCount,
            data.summary.uniqueVerifiedPublications,
            formatScopeYears(data.scope),
            "Research participation is attributed using current recorded staff affiliations."
          ])
        );
        return { filename, csv, rowCount: slice.length, truncated };
      }

      // coauthorship_summary
      const data = await analyticsService.getAdminCollaborationAnalytics({
        startYear: query.startYear,
        endYear: query.endYear,
        facultyId: query.facultyId,
        departmentId: query.departmentId,
        rank: query.rank,
        publicationType: query.publicationType,
        researchAreaId: query.researchAreaId
      });
      const { slice, truncated } = capRows(data.topCoAuthorPairs);
      const csv = buildCsvDocument(
        [
          "Co-Author A",
          "Co-Author A Rank",
          "Co-Author A Department",
          "Co-Author A Faculty",
          "Co-Author B",
          "Co-Author B Rank",
          "Co-Author B Department",
          "Co-Author B Faculty",
          "Shared Verified Publications",
          "Cross-Department Pair",
          "Cross-Faculty Pair",
          "Scope Years",
          "Attribution Note"
        ],
        slice.map((row) => [
          row.staffA.displayName,
          row.staffA.academicRank,
          row.staffA.departmentName,
          row.staffA.facultyName,
          row.staffB.displayName,
          row.staffB.academicRank,
          row.staffB.departmentName,
          row.staffB.facultyName,
          row.sharedPublications,
          row.isCrossDepartment ? "Yes" : "No",
          row.isCrossFaculty ? "Yes" : "No",
          formatScopeYears(data.scope),
          "Research participation is attributed using current recorded staff affiliations."
        ])
      );
      return {
        filename,
        csv,
        rowCount: slice.length,
        truncated: truncated || data.topPairsTruncated
      };
    }
  };
}

export type AnalyticsExportService = ReturnType<typeof createAnalyticsExportService>;
