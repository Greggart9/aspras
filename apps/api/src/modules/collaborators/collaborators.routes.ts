import { Router, type RequestHandler } from "express";
import { Role } from "@prisma/client";
import rateLimit from "express-rate-limit";
import { env } from "../../config/env";
import { authorize } from "../../middleware/authorize";
import { validateRequest } from "../../middleware/validate";
import { createCollaboratorController } from "./collaborators.controller";
import { collaboratorRecommendationsQuerySchema } from "./collaborators.schema";
import type { CollaboratorService } from "./collaborators.service";

export interface CollaboratorRateLimitOptions {
  enabled?: boolean;
  windowMs?: number;
  limit?: number;
}

function createCollaboratorLimiter(options: CollaboratorRateLimitOptions = {}): RequestHandler {
  const enabled = options.enabled ?? env.NODE_ENV !== "test";
  if (!enabled) {
    return (_req, _res, next) => next();
  }

  return rateLimit({
    windowMs: options.windowMs ?? 60 * 1000,
    limit: options.limit ?? 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
    keyGenerator: (req) => req.auth?.user.id ?? req.ip ?? "unknown",
    message: {
      success: false,
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message: "Too many collaborator recommendation requests. Please wait a moment and try again."
      }
    }
  });
}

export function createCollaboratorRouter(deps: {
  service: CollaboratorService;
  rateLimitOptions?: CollaboratorRateLimitOptions;
}) {
  const router = Router();
  const controller = createCollaboratorController(deps.service);
  const limiter = createCollaboratorLimiter(deps.rateLimitOptions);

  // Strictly authenticated active STAFF only; subject always resolved from req.auth.user.id
  router.use(authorize(Role.STAFF));

  // Static /filters route registered before /
  router.get("/filters", controller.getFilterOptions);
  router.get(
    "/",
    limiter,
    validateRequest({ query: collaboratorRecommendationsQuerySchema }),
    controller.listRecommendations
  );

  return router;
}
