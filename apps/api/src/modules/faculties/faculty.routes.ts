import { Router, type RequestHandler } from "express";
import { Role } from "@prisma/client";
import { authorize } from "../../middleware/authorize";
import { validateRequest } from "../../middleware/validate";
import { createFacultyController } from "./faculty.controller";
import {
  createFacultySchema,
  entityIdParamSchema,
  facultyListQuerySchema,
  updateFacultySchema
} from "./faculty.schema";
import type { FacultyService } from "./faculty.service";

export function createFacultyRouter(deps: {
  service: FacultyService;
  authenticate: RequestHandler;
}) {
  const router = Router();
  const controller = createFacultyController(deps.service);
  const requireAdmin = authorize(Role.ADMIN);

  router.use(deps.authenticate, requireAdmin);

  router.get("/", validateRequest({ query: facultyListQuerySchema }), controller.list);
  router.get("/:id", validateRequest({ params: entityIdParamSchema }), controller.getById);
  router.post("/", validateRequest({ body: createFacultySchema }), controller.create);
  router.patch(
    "/:id",
    validateRequest({ params: entityIdParamSchema, body: updateFacultySchema }),
    controller.update
  );
  router.post("/:id/archive", validateRequest({ params: entityIdParamSchema }), controller.archive);
  router.post("/:id/restore", validateRequest({ params: entityIdParamSchema }), controller.restore);

  return router;
}
