import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import type { PaginationMeta } from "../../types/api";
import type { OrganizationRepository } from "../departments/department.types";
import type {
  CreateFacultyInput,
  FacultyListQuery,
  UpdateFacultyInput
} from "./faculty.schema";
import type { FacultyDto } from "./faculty.types";

export interface FacultyService {
  list(query: FacultyListQuery): Promise<{ items: FacultyDto[]; meta: PaginationMeta }>;
  getById(id: string): Promise<FacultyDto>;
  create(input: CreateFacultyInput): Promise<FacultyDto>;
  update(id: string, input: UpdateFacultyInput): Promise<FacultyDto>;
  archive(id: string): Promise<FacultyDto>;
  restore(id: string): Promise<FacultyDto>;
}

export function createFacultyService(repo: OrganizationRepository): FacultyService {
  return {
    async list(query) {
      const { items, total } = await repo.listFaculties(query);
      const { meta } = calculatePagination(query.page, query.limit, total);
      return { items, meta };
    },

    async getById(id) {
      const faculty = await repo.findFacultyById(id);
      if (!faculty) {
        throw new AppError(404, "FACULTY_NOT_FOUND", "Faculty could not be found.");
      }
      return faculty;
    },

    async create(input) {
      return repo.createFaculty({
        name: input.name,
        code: input.code,
        description: input.description ?? null
      });
    },

    async update(id, input) {
      return repo.updateFaculty(id, {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.description !== undefined ? { description: input.description } : {})
      });
    },

    async archive(id) {
      return repo.archiveFaculty(id);
    },

    async restore(id) {
      return repo.restoreFaculty(id);
    }
  };
}
