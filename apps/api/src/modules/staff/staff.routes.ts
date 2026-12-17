import { Router, type Request, type RequestHandler, type Response } from "express";
import { Role } from "@prisma/client";
import { authorize } from "../../middleware/authorize";
import { getValidated, validateRequest } from "../../middleware/validate";
import { sendSuccess } from "../../utils/api-response";
import { AppError } from "../../utils/api-error";
import {
  createCollaboratorRouter,
  type CollaboratorRateLimitOptions
} from "../collaborators/collaborators.routes";
import type { CollaboratorService } from "../collaborators/collaborators.service";
import type { AnalyticsExportService } from "../analytics/analytics-export.service";
import { createStaffAnalyticsRouter } from "../analytics/analytics.routes";
import type { AnalyticsService } from "../analytics/analytics.service";
import { createSelfProfileRouter, createSinglePhotoUploadMiddleware } from "./profile.routes";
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

  const uploadSinglePhoto = createSinglePhotoUploadMiddleware(deps.photoMaxBytes);

  // All remaining routes under /staff require ADMIN authorization
  router.use(requireAdmin);

  // Static summary route registered before dynamic /:id route
  router.get("/summary", controller.getSummary);
  router.get("/", validateRequest({ query: staffListQuerySchema }), controller.list);
  router.get("/:id", validateRequest({ params: staffIdParamSchema }), controller.getById);
  router.get(
    "/:id/photo",
    validateRequest({ params: staffIdParamSchema }),
    async (req: Request, res: Response) => {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const staff = await deps.service.getById(params!.id);
      const { buffer, mimeType } = await deps.profileService.getOwnPhoto(staff.userId);
      res.status(200);
      res.setHeader("Content-Type", mimeType);
      res.setHeader("Content-Length", String(buffer.length));
      res.setHeader("Cache-Control", "private, max-age=300");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      res.setHeader("Content-Disposition", "inline");
      res.send(buffer);
    }
  );
  router.put(
    "/:id/photo",
    validateRequest({ params: staffIdParamSchema }),
    uploadSinglePhoto,
    async (req: Request, res: Response) => {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      if (!req.file || !req.file.buffer) {
        throw new AppError(
          400,
          "INVALID_IMAGE",
          "Select a JPG, PNG, or WebP photograph to upload."
        );
      }
      const staff = await deps.service.getById(params!.id);
      await deps.profileService.uploadOwnPhoto(staff.userId, req.file.buffer);
      const updated = await deps.service.getById(params!.id);
      sendSuccess(res, updated, 200);
    }
  );
  router.delete(
    "/:id/photo",
    validateRequest({ params: staffIdParamSchema }),
    async (req: Request, res: Response) => {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const staff = await deps.service.getById(params!.id);
      await deps.profileService.removeOwnPhoto(staff.userId);
      const updated = await deps.service.getById(params!.id);
      sendSuccess(res, updated, 200);
    }
  );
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
