import { Role } from "@prisma/client";
import { Router, type RequestHandler } from "express";
import { authorize } from "../../middleware/authorize";
import { validateRequest } from "../../middleware/validate";
import type { AnalyticsExportService } from "./analytics-export.service";
import { createAnalyticsController } from "./analytics.controller";
import {
  adminAnalyticsExportQuerySchema,
  adminResearchAnalyticsQuerySchema,
  adminStaffAnalyticsQuerySchema,
  staffAnalyticsExportQuerySchema,
  staffAnalyticsQuerySchema
} from "./analytics.schema";
import type { AnalyticsService } from "./analytics.service";

export function createStaffAnalyticsRouter(deps: {
  analyticsService: AnalyticsService;
  exportService: AnalyticsExportService;
}): Router {
  const router = Router();
  const requireStaff = authorize(Role.STAFF);
  const controller = createAnalyticsController(deps.analyticsService, deps.exportService);

  router.use(requireStaff);
  router.get("/dashboard", controller.getStaffDashboard);
  router.get(
    "/analytics",
    validateRequest({ query: staffAnalyticsQuerySchema }),
    controller.getStaffAnalytics
  );
  router.get(
    "/analytics/export",
    validateRequest({ query: staffAnalyticsExportQuerySchema }),
    controller.exportStaffAnalytics
  );

  return router;
}

export function createAdminAnalyticsRouter(deps: {
  analyticsService: AnalyticsService;
  exportService: AnalyticsExportService;
  authenticate: RequestHandler;
}): Router {
  const router = Router();
  const requireAdmin = authorize(Role.ADMIN);
  const controller = createAnalyticsController(deps.analyticsService, deps.exportService);

  router.use(deps.authenticate, requireAdmin);

  router.get("/dashboard", controller.getAdminDashboard);
  router.get(
    "/analytics/staff",
    validateRequest({ query: adminStaffAnalyticsQuerySchema }),
    controller.getAdminStaffAnalytics
  );
  router.get(
    "/analytics/research",
    validateRequest({ query: adminResearchAnalyticsQuerySchema }),
    controller.getAdminResearchAnalytics
  );
  router.get(
    "/analytics/research-areas",
    validateRequest({ query: adminResearchAnalyticsQuerySchema }),
    controller.getAdminResearchAreasAnalytics
  );
  router.get(
    "/analytics/collaboration",
    validateRequest({ query: adminResearchAnalyticsQuerySchema }),
    controller.getAdminCollaborationAnalytics
  );
  router.get("/analytics/intelligence", controller.getAdminIntelligenceCoverage);
  router.get("/analytics/filters", controller.getAdminFilterOptions);
  router.get(
    "/analytics/export",
    validateRequest({ query: adminAnalyticsExportQuerySchema }),
    controller.exportAdminAnalytics
  );

  return router;
}
