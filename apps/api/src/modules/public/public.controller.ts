import type { Request, Response } from "express";
import { getValidated } from "../../middleware/validate";
import { sendSuccess } from "../../utils/api-response";
import type {
  PublicPublicationDirectoryQuery,
  PublicStaffDirectoryQuery,
  PublicStaffPublicationsQuery
} from "./public.schema";
import type { PublicService } from "./public.service";

export function createPublicController(service: PublicService) {
  return {
    async getHomepage(_req: Request, res: Response) {
      const data = await service.getHomepage();
      // Conservative privacy policy: avoid shared caching so profile visibility revocations take effect immediately
      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, data, 200);
    },

    async listStaff(_req: Request, res: Response) {
      const { query } = getValidated<unknown, PublicStaffDirectoryQuery>(res);
      const result = await service.searchPublicStaffDirectory(query!);
      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, result, 200);
    },

    async getStaffFilters(_req: Request, res: Response) {
      const filters = await service.getPublicStaffFilterOptions();
      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, filters, 200);
    },

    async getStaffProfile(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const profile = await service.getPublicStaffProfile(params!.id);
      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, profile, 200);
    },

    async listStaffPublications(_req: Request, res: Response) {
      const { params, query } = getValidated<
        unknown,
        PublicStaffPublicationsQuery,
        { id: string }
      >(res);
      const publications = await service.listPublicStaffPublications(params!.id, query!);
      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, publications, 200);
    },

    async listPublications(_req: Request, res: Response) {
      const { query } = getValidated<unknown, PublicPublicationDirectoryQuery>(res);
      const result = await service.searchPublicPublicationsDirectory(query!);
      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, result, 200);
    },

    async getPublicationFilters(_req: Request, res: Response) {
      const filters = await service.getPublicPublicationFilterOptions();
      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, filters, 200);
    },

    async getPublicationDetail(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const detail = await service.getPublicPublicationDetail(params!.id);
      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, detail, 200);
    },

    async getRelatedPublications(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const related = await service.getRelatedPublicPublications(params!.id);
      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, related, 200);
    },

    async getStaffPhoto(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const { buffer, mimeType } = await service.getPublicStaffPhoto(params!.id);
      res.status(200);
      res.setHeader("Content-Type", mimeType);
      res.setHeader("Content-Length", String(buffer.length));
      res.setHeader("Cache-Control", "no-cache, max-age=0");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      res.setHeader("Content-Disposition", "inline");
      res.send(buffer);
    }
  };
}
