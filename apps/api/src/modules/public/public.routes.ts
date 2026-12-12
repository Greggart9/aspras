import { Router } from "express";
import { z } from "zod";
import { validateRequest } from "../../middleware/validate";
import { createPublicController } from "./public.controller";
import type { PublicService } from "./public.service";

const publicStaffIdParamSchema = z.object({
  id: z.string().guid("Invalid academic staff identifier.")
});

export function createPublicRouter(deps: { service: PublicService }) {
  const router = Router();
  const controller = createPublicController(deps.service);

  router.get("/home", controller.getHomepage);
  router.get(
    "/staff/:id/photo",
    validateRequest({ params: publicStaffIdParamSchema }),
    controller.getStaffPhoto
  );

  return router;
}
