import { Role } from "@prisma/client";
import { Router, type RequestHandler } from "express";
import { authorize } from "../../middleware/authorize";
import { getValidated, validateRequest } from "../../middleware/validate";
import { sendSuccess } from "../../utils/api-response";
import {
  adminResearchAreasQuerySchema,
  createResearchAreaBodySchema,
  publicationIdParamSchema,
  researchAreaIdParamSchema,
  reviewClassificationBodySchema,
  updateResearchAreaBodySchema,
  updateResearchAreaStatusBodySchema,
  type AdminResearchAreasQuery,
  type CreateResearchAreaBody,
  type ReviewClassificationBody,
  type UpdateResearchAreaBody,
  type UpdateResearchAreaStatusBody
} from "./classification.schema";
import type { ClassificationService } from "./classification.service";

export function createAdminResearchIntelligenceRouter(deps: {
  service: ClassificationService;
  authenticate: RequestHandler;
}): Router {
  const router = Router();
  const requireAdmin = authorize(Role.ADMIN);

  router.get(
    "/research-areas",
    deps.authenticate,
    requireAdmin,
    validateRequest({ query: adminResearchAreasQuerySchema }),
    async (_req, res) => {
      const { query } = getValidated<never, AdminResearchAreasQuery>(res);
      const data = await deps.service.listAdminResearchAreas(query!);
      sendSuccess(res, data, 200);
    }
  );

  router.post(
    "/research-areas",
    deps.authenticate,
    requireAdmin,
    validateRequest({ body: createResearchAreaBodySchema }),
    async (_req, res) => {
      const { body } = getValidated<CreateResearchAreaBody>(res);
      const created = await deps.service.createResearchArea(body!);
      sendSuccess(res, created, 201);
    }
  );

  router.post(
    "/research-areas/sync-embeddings",
    deps.authenticate,
    requireAdmin,
    async (_req, res) => {
      const result = await deps.service.syncTaxonomyEmbeddings({ force: false });
      sendSuccess(res, result, 200);
    }
  );

  router.patch(
    "/research-areas/:id",
    deps.authenticate,
    requireAdmin,
    validateRequest({ params: researchAreaIdParamSchema, body: updateResearchAreaBodySchema }),
    async (_req, res) => {
      const { body, params } = getValidated<UpdateResearchAreaBody, never, { id: string }>(res);
      const updated = await deps.service.updateResearchArea(params!.id, body!);
      sendSuccess(res, updated, 200);
    }
  );

  router.patch(
    "/research-areas/:id/status",
    deps.authenticate,
    requireAdmin,
    validateRequest({
      params: researchAreaIdParamSchema,
      body: updateResearchAreaStatusBodySchema
    }),
    async (_req, res) => {
      const { body, params } = getValidated<UpdateResearchAreaStatusBody, never, { id: string }>(
        res
      );
      const updated = await deps.service.updateResearchAreaStatus(params!.id, body!.isActive);
      sendSuccess(res, updated, 200);
    }
  );

  router.get(
    "/publications/:id/intelligence",
    deps.authenticate,
    requireAdmin,
    validateRequest({ params: publicationIdParamSchema }),
    async (_req, res) => {
      const { params } = getValidated<never, never, { id: string }>(res);
      const data = await deps.service.getAdminPublicationIntelligence(params!.id);
      sendSuccess(res, data, 200);
    }
  );

  router.post(
    "/publications/:id/intelligence/reprocess",
    deps.authenticate,
    requireAdmin,
    validateRequest({ params: publicationIdParamSchema }),
    async (_req, res) => {
      const { params } = getValidated<never, never, { id: string }>(res);
      const data = await deps.service.requestReprocessPublication(params!.id);
      sendSuccess(res, data, 202);
    }
  );

  router.post(
    "/publications/:id/intelligence/review",
    deps.authenticate,
    requireAdmin,
    validateRequest({ params: publicationIdParamSchema, body: reviewClassificationBodySchema }),
    async (req, res) => {
      const { body, params } = getValidated<ReviewClassificationBody, never, { id: string }>(res);
      const data = await deps.service.reviewPublicationClassification(
        params!.id,
        req.auth!.user.id,
        body!
      );
      sendSuccess(res, data, 200);
    }
  );

  return router;
}

export function createStaffPublicationIntelligenceRouter(deps: {
  service: ClassificationService;
  authenticate: RequestHandler;
}): Router {
  const router = Router();
  const requireStaff = authorize(Role.STAFF);

  router.get(
    "/me/:id/intelligence",
    deps.authenticate,
    requireStaff,
    validateRequest({ params: publicationIdParamSchema }),
    async (req, res) => {
      const { params } = getValidated<never, never, { id: string }>(res);
      const data = await deps.service.getStaffPublicationIntelligence(
        req.auth!.user.id,
        params!.id
      );
      sendSuccess(res, data, 200);
    }
  );

  return router;
}
