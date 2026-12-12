import type { Request, Response } from "express";
import { getValidated } from "../../middleware/validate";
import { sendPaginated, sendSuccess } from "../../utils/api-response";
import type {
  CreateDepartmentInput,
  DepartmentListQuery,
  UpdateDepartmentInput
} from "./department.schema";
import type { DepartmentService } from "./department.service";

export function createDepartmentController(service: DepartmentService) {
  return {
    async getSummary(_req: Request, res: Response) {
      const summary = await service.getSummary();
      sendSuccess(res, summary, 200);
    },

    async list(_req: Request, res: Response) {
      const { query } = getValidated<unknown, DepartmentListQuery>(res);
      const result = await service.list(query!);
      sendPaginated(res, result.items, result.meta, 200);
    },

    async getById(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const department = await service.getById(params!.id);
      sendSuccess(res, department, 200);
    },

    async create(_req: Request, res: Response) {
      const { body } = getValidated<CreateDepartmentInput>(res);
      const created = await service.create(body!);
      sendSuccess(res, created, 201);
    },

    async update(_req: Request, res: Response) {
      const { params, body } = getValidated<UpdateDepartmentInput, unknown, { id: string }>(res);
      const updated = await service.update(params!.id, body!);
      sendSuccess(res, updated, 200);
    },

    async archive(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const archived = await service.archive(params!.id);
      sendSuccess(res, archived, 200);
    },

    async restore(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const restored = await service.restore(params!.id);
      sendSuccess(res, restored, 200);
    }
  };
}
