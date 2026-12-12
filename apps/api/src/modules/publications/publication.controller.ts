import type { Request, Response } from "express";
import { getValidated } from "../../middleware/validate";
import { AppError } from "../../utils/api-error";
import { sendNoContent, sendPaginated, sendSuccess } from "../../utils/api-response";
import type {
  AdminPublicationListQuery,
  AuthorLookupQuery,
  CreatePublicationInput,
  DuplicateCheckInput,
  RejectPublicationInput,
  StaffPublicationListQuery,
  UpdatePublicationInput,
  VerifyPublicationInput
} from "./publication.schema";
import type { PublicationService } from "./publication.service";

function requireUserId(req: Request): string {
  if (!req.auth) {
    throw new AppError(401, "AUTHENTICATION_REQUIRED", "Authentication is required.");
  }
  return req.auth.user.id;
}

export function createPublicationController(service: PublicationService) {
  return {
    async getStaffSummary(req: Request, res: Response) {
      const summary = await service.getStaffSummary(requireUserId(req));
      sendSuccess(res, summary, 200);
    },

    async listStaff(req: Request, res: Response) {
      const { query } = getValidated<unknown, StaffPublicationListQuery>(res);
      const result = await service.listStaffPublications(requireUserId(req), query!);
      sendPaginated(res, result.items, result.meta, 200);
    },

    async getStaffById(req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const publication = await service.getStaffPublication(requireUserId(req), params!.id);
      sendSuccess(res, publication, 200);
    },

    async createDraft(req: Request, res: Response) {
      const { body } = getValidated<CreatePublicationInput>(res);
      const created = await service.createDraft(requireUserId(req), body!);
      sendSuccess(res, created, 201);
    },

    async updatePublication(req: Request, res: Response) {
      const { params, body } = getValidated<UpdatePublicationInput, unknown, { id: string }>(res);
      const updated = await service.updatePublication(requireUserId(req), params!.id, body!);
      sendSuccess(res, updated, 200);
    },

    async deleteDraft(req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      await service.deleteDraft(requireUserId(req), params!.id);
      sendNoContent(res);
    },

    async submitPublication(req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const submitted = await service.submitPublication(requireUserId(req), params!.id);
      sendSuccess(res, submitted, 200);
    },

    async listAuthorOptions(_req: Request, res: Response) {
      const { query } = getValidated<unknown, AuthorLookupQuery>(res);
      const options = await service.listInternalAuthorOptions(query!);
      sendSuccess(res, options, 200);
    },

    async checkDuplicates(req: Request, res: Response) {
      const { body } = getValidated<DuplicateCheckInput>(res);
      const result = await service.checkStaffDuplicates(requireUserId(req), body!);
      sendSuccess(res, result, 200);
    },

    async getAdminSummary(_req: Request, res: Response) {
      const summary = await service.getAdminSummary();
      sendSuccess(res, summary, 200);
    },

    async listAdmin(_req: Request, res: Response) {
      const { query } = getValidated<unknown, AdminPublicationListQuery>(res);
      const result = await service.listAdminPublications(query!);
      sendPaginated(res, result.items, result.meta, 200);
    },

    async getAdminById(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const publication = await service.getAdminPublication(params!.id);
      sendSuccess(res, publication, 200);
    },

    async verifyPublication(req: Request, res: Response) {
      const { params, body } = getValidated<VerifyPublicationInput, unknown, { id: string }>(res);
      const verified = await service.verifyPublication(requireUserId(req), params!.id, body!);
      sendSuccess(res, verified, 200);
    },

    async rejectPublication(req: Request, res: Response) {
      const { params, body } = getValidated<RejectPublicationInput, unknown, { id: string }>(res);
      const rejected = await service.rejectPublication(requireUserId(req), params!.id, body!);
      sendSuccess(res, rejected, 200);
    }
  };
}
