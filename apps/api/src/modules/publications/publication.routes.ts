import { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { Role } from "@prisma/client";
import { authorize } from "../../middleware/authorize";
import { validateRequest } from "../../middleware/validate";
import { createPublicationController } from "./publication.controller";
import {
  adminPublicationListQuerySchema,
  assertNoForbiddenPublicationFields,
  authorLookupQuerySchema,
  createPublicationSchema,
  duplicateCheckSchema,
  publicationIdParamSchema,
  rejectPublicationSchema,
  staffPublicationListQuerySchema,
  updatePublicationSchema,
  verifyPublicationSchema
} from "./publication.schema";
import type { PublicationService } from "./publication.service";

function rejectForbiddenPublicationFields(req: Request, _res: Response, next: NextFunction) {
  try {
    assertNoForbiddenPublicationFields(req.body);
    next();
  } catch (error) {
    next(error);
  }
}

export function createPublicationRouter(deps: {
  service: PublicationService;
  authenticate: RequestHandler;
}) {
  const router = Router();
  const controller = createPublicationController(deps.service);
  const requireStaff = authorize(Role.STAFF);
  const requireAdmin = authorize(Role.ADMIN);

  router.use(deps.authenticate);

  // Authenticated STAFF author lookup for internal authorship attribution (static route)
  router.get(
    "/authors/options",
    requireStaff,
    validateRequest({ query: authorLookupQuerySchema }),
    controller.listAuthorOptions
  );

  // STAFF self-service publication routes (static routes registered before dynamic :id)
  const staffRouter = Router();
  staffRouter.use(requireStaff);
  staffRouter.get("/summary", controller.getStaffSummary);
  staffRouter.post(
    "/duplicate-check",
    validateRequest({ body: duplicateCheckSchema }),
    controller.checkDuplicates
  );
  staffRouter.get(
    "/",
    validateRequest({ query: staffPublicationListQuerySchema }),
    controller.listStaff
  );
  staffRouter.post(
    "/",
    rejectForbiddenPublicationFields,
    validateRequest({ body: createPublicationSchema }),
    controller.createDraft
  );
  staffRouter.get(
    "/:id",
    validateRequest({ params: publicationIdParamSchema }),
    controller.getStaffById
  );
  staffRouter.patch(
    "/:id",
    rejectForbiddenPublicationFields,
    validateRequest({ params: publicationIdParamSchema, body: updatePublicationSchema }),
    controller.updatePublication
  );
  staffRouter.delete(
    "/:id",
    validateRequest({ params: publicationIdParamSchema }),
    controller.deleteDraft
  );
  staffRouter.post(
    "/:id/submit",
    validateRequest({ params: publicationIdParamSchema }),
    controller.submitPublication
  );
  router.use("/me", staffRouter);

  // ADMIN publication review & management routes (static routes before dynamic :id)
  const adminRouter = Router();
  adminRouter.use(requireAdmin);
  adminRouter.get("/summary", controller.getAdminSummary);
  adminRouter.get(
    "/",
    validateRequest({ query: adminPublicationListQuerySchema }),
    controller.listAdmin
  );
  adminRouter.get(
    "/:id",
    validateRequest({ params: publicationIdParamSchema }),
    controller.getAdminById
  );
  adminRouter.post(
    "/:id/verify",
    validateRequest({ params: publicationIdParamSchema, body: verifyPublicationSchema }),
    controller.verifyPublication
  );
  adminRouter.post(
    "/:id/reject",
    validateRequest({ params: publicationIdParamSchema, body: rejectPublicationSchema }),
    controller.rejectPublication
  );
  router.use("/admin", adminRouter);

  return router;
}
