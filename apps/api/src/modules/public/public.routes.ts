import { Router, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../../config/env";
import { validateRequest } from "../../middleware/validate";
import { createPublicController } from "./public.controller";
import {
  publicPublicationDirectoryQuerySchema,
  publicPublicationIdParamSchema,
  publicStaffDirectoryQuerySchema,
  publicStaffIdParamSchema,
  publicStaffPublicationsQuerySchema
} from "./public.schema";
import type { PublicService } from "./public.service";

export interface PublicSearchRateLimitOptions {
  enabled?: boolean;
  windowMs?: number;
  limit?: number;
}

function createIntelligentSearchLimiter(options: PublicSearchRateLimitOptions = {}): RequestHandler {
  const enabled = options.enabled ?? env.NODE_ENV !== "test";
  if (!enabled) {
    return (_req, _res, next) => next();
  }

  return rateLimit({
    windowMs: options.windowMs ?? 60 * 1000,
    limit: options.limit ?? 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
    skip: (req) => {
      const mode = typeof req.query.mode === "string" ? req.query.mode.trim() : "";
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      return mode !== "intelligent" || q.length === 0;
    },
    message: {
      success: false,
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message:
          "Too many intelligent search requests. Please wait a moment or switch to standard search."
      }
    }
  });
}

export function createPublicRouter(deps: {
  service: PublicService;
  searchRateLimitOptions?: PublicSearchRateLimitOptions;
}) {
  const router = Router();
  const controller = createPublicController(deps.service);
  const intelligentSearchLimiter = createIntelligentSearchLimiter(deps.searchRateLimitOptions);

  router.get("/home", controller.getHomepage);

  // Static routes MUST be registered before dynamic /staff/:id routes
  router.get(
    "/staff",
    intelligentSearchLimiter,
    validateRequest({ query: publicStaffDirectoryQuerySchema }),
    controller.listStaff
  );
  router.get("/staff/filters", controller.getStaffFilters);
  router.get(
    "/staff/:id",
    validateRequest({ params: publicStaffIdParamSchema }),
    controller.getStaffProfile
  );
  router.get(
    "/staff/:id/publications",
    validateRequest({
      params: publicStaffIdParamSchema,
      query: publicStaffPublicationsQuerySchema
    }),
    controller.listStaffPublications
  );
  router.get(
    "/staff/:id/photo",
    validateRequest({ params: publicStaffIdParamSchema }),
    controller.getStaffPhoto
  );

  // Phase 12 — Public research publication routes (static /filters before /:id)
  router.get(
    "/publications",
    validateRequest({ query: publicPublicationDirectoryQuerySchema }),
    controller.listPublications
  );
  router.get("/publications/filters", controller.getPublicationFilters);
  router.get(
    "/publications/:id",
    validateRequest({ params: publicPublicationIdParamSchema }),
    controller.getPublicationDetail
  );
  router.get(
    "/publications/:id/related",
    validateRequest({ params: publicPublicationIdParamSchema }),
    controller.getRelatedPublications
  );

  return router;
}
