import type { Request, Response } from "express";
import { getValidated } from "../../middleware/validate";
import { sendPaginated, sendSuccess } from "../../utils/api-response";
import type { CreateStaffInput, StaffListQuery, UpdateStaffInput } from "./staff.schema";
import type { StaffService } from "./staff.service";

export function createStaffController(service: StaffService) {
  return {
    async getSummary(_req: Request, res: Response) {
      const summary = await service.getSummary();
      sendSuccess(res, summary, 200);
    },

    async list(_req: Request, res: Response) {
      const { query } = getValidated<unknown, StaffListQuery>(res);
      const result = await service.list(query!);
      sendPaginated(res, result.items, result.meta, 200);
    },

    async getById(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const staff = await service.getById(params!.id);
      sendSuccess(res, staff, 200);
    },

    async create(_req: Request, res: Response) {
      const { body } = getValidated<CreateStaffInput>(res);
      const result = await service.create(body!);
      sendSuccess(res, result, 201);
    },

    async update(_req: Request, res: Response) {
      const { params, body } = getValidated<UpdateStaffInput, unknown, { id: string }>(res);
      const updated = await service.update(params!.id, body!);
      sendSuccess(res, updated, 200);
    },

    async sendInvitation(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const result = await service.sendInvitation(params!.id);
      sendSuccess(res, result, 200);
    },

    async deactivate(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const deactivated = await service.deactivate(params!.id);
      sendSuccess(res, deactivated, 200);
    },

    async reactivate(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const reactivated = await service.reactivate(params!.id);
      sendSuccess(res, reactivated, 200);
    }
  };
}
