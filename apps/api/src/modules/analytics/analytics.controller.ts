import type { Request, Response } from "express";
import { getValidated } from "../../middleware/validate";
import { sendSuccess } from "../../utils/api-response";
import type { AnalyticsExportService, CsvExportResult } from "./analytics-export.service";
import type {
  AdminAnalyticsExportQuery,
  AdminResearchAnalyticsQuery,
  AdminStaffAnalyticsQuery,
  StaffAnalyticsExportQuery,
  StaffAnalyticsQuery
} from "./analytics.schema";
import type { AnalyticsService } from "./analytics.service";

function applyPrivateNoStore(res: Response): void {
  res.setHeader("Cache-Control", "private, no-store");
}

function sendCsvResponse(res: Response, result: CsvExportResult): void {
  applyPrivateNoStore(res);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Export-Row-Count", String(result.rowCount));
  res.setHeader("X-Export-Truncated", result.truncated ? "true" : "false");
  res.status(200).send(result.csv);
}

export function createAnalyticsController(
  analyticsService: AnalyticsService,
  exportService: AnalyticsExportService
) {
  return {
    async getStaffDashboard(req: Request, res: Response) {
      applyPrivateNoStore(res);
      const data = await analyticsService.getStaffDashboardSummary(req.auth!.user.id);
      sendSuccess(res, data, 200);
    },

    async getStaffAnalytics(req: Request, res: Response) {
      applyPrivateNoStore(res);
      const { query } = getValidated<never, StaffAnalyticsQuery>(res);
      const data = await analyticsService.getStaffAnalytics(req.auth!.user.id, query ?? {});
      sendSuccess(res, data, 200);
    },

    async exportStaffAnalytics(req: Request, res: Response) {
      const { query } = getValidated<never, StaffAnalyticsExportQuery>(res);
      const result = await exportService.exportStaffReport(req.auth!.user.id, query!);
      sendCsvResponse(res, result);
    },

    async getAdminDashboard(_req: Request, res: Response) {
      applyPrivateNoStore(res);
      const data = await analyticsService.getAdminDashboard();
      sendSuccess(res, data, 200);
    },

    async getAdminStaffAnalytics(_req: Request, res: Response) {
      applyPrivateNoStore(res);
      const { query } = getValidated<never, AdminStaffAnalyticsQuery>(res);
      const data = await analyticsService.getAdminStaffAnalytics(
        query ?? { accountStatus: "all" }
      );
      sendSuccess(res, data, 200);
    },

    async getAdminResearchAnalytics(_req: Request, res: Response) {
      applyPrivateNoStore(res);
      const { query } = getValidated<never, AdminResearchAnalyticsQuery>(res);
      const data = await analyticsService.getAdminResearchAnalytics(query ?? {});
      sendSuccess(res, data, 200);
    },

    async getAdminResearchAreasAnalytics(_req: Request, res: Response) {
      applyPrivateNoStore(res);
      const { query } = getValidated<never, AdminResearchAnalyticsQuery>(res);
      const data = await analyticsService.getAdminResearchAreasAnalytics(query ?? {});
      sendSuccess(res, data, 200);
    },

    async getAdminCollaborationAnalytics(_req: Request, res: Response) {
      applyPrivateNoStore(res);
      const { query } = getValidated<never, AdminResearchAnalyticsQuery>(res);
      const data = await analyticsService.getAdminCollaborationAnalytics(query ?? {});
      sendSuccess(res, data, 200);
    },

    async getAdminIntelligenceCoverage(_req: Request, res: Response) {
      applyPrivateNoStore(res);
      const data = await analyticsService.getAdminIntelligenceCoverage();
      sendSuccess(res, data, 200);
    },

    async getAdminFilterOptions(_req: Request, res: Response) {
      applyPrivateNoStore(res);
      const data = await analyticsService.getAdminFilterOptions();
      sendSuccess(res, data, 200);
    },

    async exportAdminAnalytics(_req: Request, res: Response) {
      const { query } = getValidated<never, AdminAnalyticsExportQuery>(res);
      const result = await exportService.exportAdminReport(query!);
      sendCsvResponse(res, result);
    }
  };
}
