import { Router, type RequestHandler } from "express";
import { Role } from "@prisma/client";
import { authorize } from "../../middleware/authorize";
import { validateRequest } from "../../middleware/validate";
import { entityIdParamSchema } from "../faculties/faculty.schema";
import { createDepartmentController } from "./department.controller";
import {
  createDepartmentSchema,
  departmentListQuerySchema,
  updateDepartmentSchema
} from "./department.schema";
import type { DepartmentService } from "./department.service";

export function createDepartmentRouter(deps: {
  service: DepartmentService;
  authenticate: RequestHandler;
}) {
  const router = Router();
  const controller = createDepartmentController(deps.service);
  const requireAdmin = authorize(Role.ADMIN);

  router.use(deps.authenticate, requireAdmin);

  // Static summary route registered before dynamic /:id parameter route
  router.get("/summary", controller.getSummary);
  router.get("/", validateRequest({ query: departmentListQuerySchema }), controller.list);
  router.get("/:id", validateRequest({ params: entityIdParamSchema }), controller.getById);
  router.post("/", validateRequest({ body: createDepartmentSchema }), controller.create);
  router.patch(
    "/:id",
    validateRequest({ params: entityIdParamSchema, body: updateDepartmentSchema }),
    controller.update
  );
  router.post("/:id/archive", validateRequest({ params: entityIdParamSchema }), controller.archive);
  router.post("/:id/restore", validateRequest({ params: entityIdParamSchema }), controller.restore);

  return router;
}
