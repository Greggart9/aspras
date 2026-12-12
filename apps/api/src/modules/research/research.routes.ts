import { Router, type RequestHandler } from "express";
import { validateRequest } from "../../middleware/validate";
import { createProfileController } from "../staff/profile.controller";
import { researchAreasQuerySchema } from "../staff/profile.schema";
import type { ProfileService } from "../staff/profile.service";

export function createResearchRouter(deps: {
  profileService: ProfileService;
  authenticate: RequestHandler;
}) {
  const router = Router();
  const controller = createProfileController(deps.profileService);

  router.get(
    "/areas",
    deps.authenticate,
    validateRequest({ query: researchAreasQuerySchema }),
    controller.listResearchAreas
  );

  return router;
}
