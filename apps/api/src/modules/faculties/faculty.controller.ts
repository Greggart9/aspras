import type { Request, Response } from "express";
import { getValidated } from "../../middleware/validate";
import { sendPaginated, sendSuccess } from "../../utils/api-response";
import type {
  CreateFacultyInput,
  FacultyListQuery,
  UpdateFacultyInput
} from "./faculty.schema";
import type { FacultyService } from "./faculty.service";

export function createFacultyController(service: FacultyService) {
  return {
    async list(_req: Request, res: Response) {
      const { query } = getValidated<unknown, FacultyListQuery>(res);
      const result = await service.list(query!);
      sendPaginated(res, result.items, result.meta, 200);
    },

    async getById(_req: Request, res: Response) {
      const { params } = getValidated<unknown, unknown, { id: string }>(res);
      const faculty = await service.getById(params!.id);
      sendSuccess(res, faculty, 200);
    },

    async create(_req: Request, res: Response) {
      const { body } = getValidated<CreateFacultyInput>(res);
      const created = await service.create(body!);
      sendSuccess(res, created, 201);
    },

    async update(_req: Request, res: Response) {
      const { params, body } = getValidated<UpdateFacultyInput, unknown, { id: string }>(res);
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
