import type { Request, Response } from "express";
import { getValidated } from "../../middleware/validate";
import { AppError } from "../../utils/api-error";
import { sendSuccess } from "../../utils/api-response";
import type { CollaboratorRecommendationsQuery } from "./collaborators.schema";
import type { CollaboratorService } from "./collaborators.service";

function requireAuthenticatedStaffUserId(req: Request): string {
  if (!req.auth) {
    throw new AppError(401, "AUTHENTICATION_REQUIRED", "Authentication is required.");
  }
  return req.auth.user.id;
}

export function createCollaboratorController(service: CollaboratorService) {
  return {
    async listRecommendations(req: Request, res: Response) {
      const userId = requireAuthenticatedStaffUserId(req);
      const { query } = getValidated<unknown, CollaboratorRecommendationsQuery>(res);
      const result = await service.getOwnRecommendations(userId, query!);
      // Personalized recommendations must never be stored in shared caches
      res.setHeader("Cache-Control", "private, no-store");
      sendSuccess(res, result, 200);
    },

    async getFilterOptions(_req: Request, res: Response) {
      const options = await service.getFilterOptions();
      res.setHeader("Cache-Control", "private, no-store");
      sendSuccess(res, options, 200);
    }
  };
}
