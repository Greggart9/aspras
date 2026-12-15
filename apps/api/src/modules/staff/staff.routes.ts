import { Router, type RequestHandler } from "express";
import { Role } from "@prisma/client";
import { authorize } from "../../middleware/authorize";
import { validateRequest } from "../../middleware/validate";
import {
  createCollaboratorRouter,
  type CollaboratorRateLimitOptions
} from "../collaborators/collaborators.routes";
import type { CollaboratorService } from "../collaborators/collaborators.service";
import type { AnalyticsExportService } from "../analytics/analytics-export.service";
import { createStaffAnalyticsRouter } from "../analytics/analytics.routes";
import type { AnalyticsService } from "../analytics/analytics.service";
import { createSelfProfileRouter } from "./profile.routes";
import type { ProfileService } from "./profile.service";
import { createStaffController } from "./staff.controller";
import {
  createStaffSchema,
  staffIdParamSchema,
  staffListQuerySchema,
  updateStaffSchema
} from "./staff.schema";
import type { StaffService } from "./staff.service";

export function createStaffRouter(deps: {
  service: StaffService;
  profileService: ProfileService;
  collaboratorService?: CollaboratorService;
  collaboratorRateLimitOptions?: CollaboratorRateLimitOptions;
  analyticsService?: AnalyticsService;
  analyticsExportService?: AnalyticsExportService;
  photoMaxBytes: number;
  authenticate: RequestHandler;
}) {
  const router = Router();
  const controller = createStaffController(deps.service);
  const requireAdmin = authorize(Role.ADMIN);

  router.use(deps.authenticate);

  // Static self-service collaborator, analytics & profile routes (/staff/me*) registered BEFORE admin-only /:id routes
  if (deps.collaboratorService) {
    router.use(
      "/me/collaborators",
      createCollaboratorRouter({
        service: deps.collaboratorService,
        rateLimitOptions: deps.collaboratorRateLimitOptions
      })
    );
  }
  if (deps.analyticsService && deps.analyticsExportService) {
    router.use(
      "/me",
      createStaffAnalyticsRouter({
        analyticsService: deps.analyticsService,
        exportService: deps.analyticsExportService
      })
    );
  }
  router.use(
    "/me",
    createSelfProfileRouter({
      service: deps.profileService,
      photoMaxBytes: deps.photoMaxBytes
    })
  );

  // All remaining routes under /staff require ADMIN authorization
  router.use(requireAdmin);

  // Static summary route registered before dynamic /:id route
  router.get("/summary", controller.getSummary);
  router.get("/", validateRequest({ query: staffListQuerySchema }), controller.list);
  router.get("/:id", validateRequest({ params: staffIdParamSchema }), controller.getById);
  router.post("/", validateRequest({ body: createStaffSchema }), controller.create);
  router.patch(
    "/:id",
    validateRequest({ params: staffIdParamSchema, body: updateStaffSchema }),
    controller.update
  );
  router.post(
    "/:id/invite",
    validateRequest({ params: staffIdParamSchema }),
    controller.sendInvitation
  );
  router.post(
    "/:id/deactivate",
    validateRequest({ params: staffIdParamSchema }),
    controller.deactivate
  );
  router.post(
    "/:id/reactivate",
    validateRequest({ params: staffIdParamSchema }),
    controller.reactivate
  );

  return router;
}
