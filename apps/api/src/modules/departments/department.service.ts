import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import type { PaginationMeta } from "../../types/api";
import type {
  CreateDepartmentInput,
  DepartmentListQuery,
  UpdateDepartmentInput
} from "./department.schema";
import type {
  DepartmentDto,
  OrganizationRepository,
  OrganizationSummaryDto
} from "./department.types";

export interface DepartmentService {
  getSummary(): Promise<OrganizationSummaryDto>;
  list(query: DepartmentListQuery): Promise<{ items: DepartmentDto[]; meta: PaginationMeta }>;
  getById(id: string): Promise<DepartmentDto>;
  create(input: CreateDepartmentInput): Promise<DepartmentDto>;
  update(id: string, input: UpdateDepartmentInput): Promise<DepartmentDto>;
  archive(id: string): Promise<DepartmentDto>;
  restore(id: string): Promise<DepartmentDto>;
}

export function createDepartmentService(repo: OrganizationRepository): DepartmentService {
  return {
    async getSummary() {
      return repo.getSummary();
    },

    async list(query) {
      const { items, total } = await repo.listDepartments(query);
      const { meta } = calculatePagination(query.page, query.limit, total);
      return { items, meta };
    },

    async getById(id) {
      const department = await repo.findDepartmentById(id);
      if (!department) {
        throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Department could not be found.");
      }
      return department;
    },

    async create(input) {
      return repo.createDepartment({
        name: input.name,
        code: input.code,
        facultyId: input.facultyId,
        description: input.description ?? null
      });
    },

    async update(id, input) {
      return repo.updateDepartment(id, {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.facultyId !== undefined ? { facultyId: input.facultyId } : {}),
        ...(input.description !== undefined ? { description: input.description } : {})
      });
    },

    async archive(id) {
      return repo.archiveDepartment(id);
    },

    async restore(id) {
      return repo.restoreDepartment(id);
    }
  };
}
