import type { Request, Response } from "express";
import { getValidated } from "../../middleware/validate";
import { sendSuccess } from "../../utils/api-response";
import type { PublicService } from "./public.service";

export function createPublicController(service: PublicService) {
  return {
    async getHomepage(_req: Request, res: Response) {
      const data = await service.getHomepage();
      // Conservative privacy policy: avoid shared caching so profile visibility revocations take effect immediately
      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, data, 200);
    },

    async getStaffPhoto(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const { buffer, mimeType } = await service.getPublicStaffPhoto(params!.id);
      res.status(200);
      res.setHeader("Content-Type", mimeType);
      res.setHeader("Content-Length", String(buffer.length));
      // Short/no-cache so revoking public profile visibility promptly stops photo serving
      res.setHeader("Cache-Control", "no-cache, max-age=0");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      res.setHeader("Content-Disposition", "inline");
      res.send(buffer);
    }
  };
}
