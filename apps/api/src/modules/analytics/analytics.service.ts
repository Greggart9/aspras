import type {
  AdminAnalyticsFilterOptionsDto,
  AdminCollaborationAnalyticsDto,
  AdminDashboardDto,
  AdminIntelligenceCoverageDto,
  AdminResearchAnalyticsDto,
  AdminResearchAreasAnalyticsDto,
  AdminStaffAnalyticsDto,
  AnalyticsRepository,
  StaffAnalyticsDto,
  StaffDashboardSummaryDto
} from "./analytics.types";
import type {
  AdminResearchAnalyticsQuery,
  AdminStaffAnalyticsQuery,
  StaffAnalyticsQuery
} from "./analytics.schema";

export type PublicStaffAnalyticsResponseDto = Omit<
  StaffAnalyticsDto,
  "verifiedPublicationExportRows"
>;
export type PublicAdminStaffAnalyticsResponseDto = Omit<
  AdminStaffAnalyticsDto,
  "staffExportRows"
>;
export type PublicAdminResearchAnalyticsResponseDto = Omit<
  AdminResearchAnalyticsDto,
  "publicationExportRows"
>;

export interface AnalyticsService {
  getStaffDashboardSummary(userId: string): Promise<StaffDashboardSummaryDto>;
  getStaffAnalytics(
    userId: string,
    query: StaffAnalyticsQuery
  ): Promise<PublicStaffAnalyticsResponseDto>;
  getStaffAnalyticsFull(userId: string, query: StaffAnalyticsQuery): Promise<StaffAnalyticsDto>;
  getAdminDashboard(): Promise<AdminDashboardDto>;
  getAdminStaffAnalytics(
    query: AdminStaffAnalyticsQuery
  ): Promise<PublicAdminStaffAnalyticsResponseDto>;
  getAdminStaffAnalyticsFull(query: AdminStaffAnalyticsQuery): Promise<AdminStaffAnalyticsDto>;
  getAdminResearchAnalytics(
    query: AdminResearchAnalyticsQuery
  ): Promise<PublicAdminResearchAnalyticsResponseDto>;
  getAdminResearchAnalyticsFull(
    query: AdminResearchAnalyticsQuery
  ): Promise<AdminResearchAnalyticsDto>;
  getAdminResearchAreasAnalytics(
    query: AdminResearchAnalyticsQuery
  ): Promise<AdminResearchAreasAnalyticsDto>;
  getAdminCollaborationAnalytics(
    query: AdminResearchAnalyticsQuery
  ): Promise<AdminCollaborationAnalyticsDto>;
  getAdminIntelligenceCoverage(): Promise<AdminIntelligenceCoverageDto>;
  getAdminFilterOptions(): Promise<AdminAnalyticsFilterOptionsDto>;
}

export function createAnalyticsService(repo: AnalyticsRepository): AnalyticsService {
  return {
    getStaffDashboardSummary(userId: string) {
      return repo.getStaffDashboardSummary(userId);
    },

    async getStaffAnalytics(userId: string, query: StaffAnalyticsQuery) {
      const full = await repo.getStaffAnalytics(userId, query);
      return {
        scope: full.scope,
        summary: full.summary,
        annualTrend: full.annualTrend,
        publicationTypes: full.publicationTypes,
        confirmedResearchAreas: full.confirmedResearchAreas,
        declaredResearchInterests: full.declaredResearchInterests,
        coAuthors: full.coAuthors,
        metadata: full.metadata
      };
    },

    getStaffAnalyticsFull(userId: string, query: StaffAnalyticsQuery) {
      return repo.getStaffAnalytics(userId, query);
    },

    getAdminDashboard() {
      return repo.getAdminDashboard();
    },

    async getAdminStaffAnalytics(query: AdminStaffAnalyticsQuery) {
      const full = await repo.getAdminStaffAnalytics(query);
      return {
        scope: full.scope,
        summary: full.summary,
        byAccountStatus: full.byAccountStatus,
        byFaculty: full.byFaculty,
        byDepartment: full.byDepartment,
        byRank: full.byRank,
        qualifications: full.qualifications,
        specializations: full.specializations,
        profileCompleteness: full.profileCompleteness,
        metadata: full.metadata
      };
    },

    getAdminStaffAnalyticsFull(query: AdminStaffAnalyticsQuery) {
      return repo.getAdminStaffAnalytics(query);
    },

    async getAdminResearchAnalytics(query: AdminResearchAnalyticsQuery) {
      const full = await repo.getAdminResearchAnalytics(query);
      return {
        scope: full.scope,
        summary: full.summary,
        annualTrend: full.annualTrend,
        publicationTypes: full.publicationTypes,
        facultyParticipation: full.facultyParticipation,
        departmentParticipation: full.departmentParticipation,
        metadata: full.metadata
      };
    },

    getAdminResearchAnalyticsFull(query: AdminResearchAnalyticsQuery) {
      return repo.getAdminResearchAnalytics(query);
    },

    getAdminResearchAreasAnalytics(query: AdminResearchAnalyticsQuery) {
      return repo.getAdminResearchAreasAnalytics(query);
    },

    getAdminCollaborationAnalytics(query: AdminResearchAnalyticsQuery) {
      return repo.getAdminCollaborationAnalytics(query);
    },

    getAdminIntelligenceCoverage() {
      return repo.getAdminIntelligenceCoverage();
    },

    getAdminFilterOptions() {
      return repo.getAdminFilterOptions();
    }
  };
}
