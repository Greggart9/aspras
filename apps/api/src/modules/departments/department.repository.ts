import { Prisma, UserStatus, type PrismaClient } from "@prisma/client";
import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import type {
  CreateFacultyData,
  FacultyDto,
  FacultyListParams,
  OrganizationStatus,
  UpdateFacultyData
} from "../faculties/faculty.types";
import type {
  CreateDepartmentData,
  DepartmentDto,
  DepartmentListParams,
  OrganizationRepository,
  OrganizationSummaryDto,
  UpdateDepartmentData
} from "./department.types";

type TxClient = Prisma.TransactionClient;

function toStatus(isActive: boolean): OrganizationStatus {
  return isActive ? "active" : "archived";
}

const facultySelect = {
  id: true,
  name: true,
  code: true,
  description: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: {
      departments: true
    }
  },
  departments: {
    where: { isActive: true },
    select: { id: true }
  }
} as const;

type FacultyRow = Prisma.FacultyGetPayload<{ select: typeof facultySelect }>;

function toFacultyDto(row: FacultyRow): FacultyDto {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    description: row.description,
    status: toStatus(row.isActive),
    totalDepartments: row._count.departments,
    activeDepartments: row.departments.length,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

const departmentSelect = Prisma.validator<Prisma.DepartmentSelect>()({
  id: true,
  name: true,
  code: true,
  description: true,
  isActive: true,
  facultyId: true,
  createdAt: true,
  updatedAt: true,
  faculty: {
    select: {
      id: true,
      name: true,
      code: true,
      isActive: true
    }
  },
  _count: {
    select: {
      staff: true
    }
  },
  staff: {
    where: {
      user: {
        status: { in: [UserStatus.ACTIVE, UserStatus.INVITED] }
      }
    },
    select: { id: true }
  }
});

type DepartmentRow = Prisma.DepartmentGetPayload<{ select: typeof departmentSelect }>;

function toDepartmentDto(row: DepartmentRow): DepartmentDto {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    description: row.description,
    status: toStatus(row.isActive),
    facultyId: row.facultyId,
    faculty: {
      id: row.faculty.id,
      name: row.faculty.name,
      code: row.faculty.code,
      status: toStatus(row.faculty.isActive)
    },
    totalStaff: row._count.staff,
    currentStaff: row.staff.length,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function mapOrganizationPrismaError(error: unknown, entity: "faculty" | "department"): never {
  if (error instanceof AppError) throw error;

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const targetText = Array.isArray(error.meta?.target)
        ? error.meta.target.join(",").toLowerCase()
        : String(error.meta?.target ?? error.message).toLowerCase();

      if (entity === "faculty") {
        if (targetText.includes("code")) {
          throw new AppError(409, "FACULTY_CODE_EXISTS", "A faculty with this code already exists.");
        }
        if (targetText.includes("name")) {
          throw new AppError(409, "FACULTY_NAME_EXISTS", "A faculty with this name already exists.");
        }
        throw new AppError(409, "ORGANIZATION_CONFLICT", "A conflicting faculty record already exists.");
      }

      if (targetText.includes("code")) {
        throw new AppError(
          409,
          "DEPARTMENT_CODE_EXISTS",
          "A department with this code already exists."
        );
      }
      if (targetText.includes("name")) {
        throw new AppError(
          409,
          "DEPARTMENT_NAME_EXISTS",
          "A department with this name already exists in the selected faculty."
        );
      }
      throw new AppError(409, "ORGANIZATION_CONFLICT", "A conflicting department record already exists.");
    }

    if (error.code === "P2034") {
      throw new AppError(
        409,
        "ORGANIZATION_CONFLICT",
        "Another administrative update conflicted with this operation. Please retry."
      );
    }
  }

  throw error;
}

/**
 * Reusable active-faculty eligibility check with row-level lock (`FOR UPDATE`).
 * Prevents concurrent faculty archival from racing with department creation/restoration/reassignment.
 */
export async function assertActiveFacultyLocked(
  tx: TxClient,
  facultyId: string
): Promise<{ id: string; isActive: boolean }> {
  const rows = await tx.$queryRaw<Array<{ id: string; is_active: boolean }>>`
    SELECT "id", "is_active" FROM "faculties" WHERE "id" = ${facultyId} FOR UPDATE
  `;
  const row = rows[0];
  if (!row) {
    throw new AppError(404, "FACULTY_NOT_FOUND", "Selected faculty could not be found.");
  }
  if (!row.is_active) {
    throw new AppError(
      409,
      "FACULTY_ARCHIVED",
      "The selected faculty is archived. Select or restore an active faculty first."
    );
  }
  return { id: row.id, isActive: row.is_active };
}

/**
 * Reusable active-department eligibility check with row-level lock (`FOR UPDATE`),
 * prepared for Phase 07 academic staff assignment workflows.
 */
export async function assertActiveDepartmentLocked(
  tx: TxClient,
  departmentId: string,
  options?: { archivedCode?: string; archivedMessage?: string }
): Promise<{ id: string; facultyId: string; isActive: boolean }> {
  const rows = await tx.$queryRaw<
    Array<{ id: string; faculty_id: string; is_active: boolean; faculty_active: boolean }>
  >`
    SELECT d."id", d."faculty_id", d."is_active", f."is_active" AS "faculty_active"
    FROM "departments" d
    INNER JOIN "faculties" f ON f."id" = d."faculty_id"
    WHERE d."id" = ${departmentId}
    FOR UPDATE OF d, f
  `;
  const row = rows[0];
  if (!row) {
    throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Selected department could not be found.");
  }
  if (!row.is_active || !row.faculty_active) {
    throw new AppError(
      409,
      options?.archivedCode ?? "DEPARTMENT_NOT_ELIGIBLE",
      options?.archivedMessage ??
        (!row.is_active
          ? "The selected department is archived and cannot receive active or invited staff assignments."
          : "The selected department belongs to an archived faculty and cannot receive staff assignments.")
    );
  }
  return { id: row.id, facultyId: row.faculty_id, isActive: row.is_active };
}

export function createPrismaOrganizationRepository(prisma: PrismaClient): OrganizationRepository {
  return {
    async getSummary(): Promise<OrganizationSummaryDto> {
      const [
        totalFaculties,
        activeFaculties,
        totalDepartments,
        activeDepartments
      ] = await Promise.all([
        prisma.faculty.count(),
        prisma.faculty.count({ where: { isActive: true } }),
        prisma.department.count(),
        prisma.department.count({ where: { isActive: true } })
      ]);

      return {
        totalFaculties,
        activeFaculties,
        archivedFaculties: totalFaculties - activeFaculties,
        totalDepartments,
        activeDepartments,
        archivedDepartments: totalDepartments - activeDepartments
      };
    },

    async listFaculties(params: FacultyListParams) {
      const where: Prisma.FacultyWhereInput = {
        ...(params.status === "active" ? { isActive: true } : {}),
        ...(params.status === "archived" ? { isActive: false } : {}),
        ...(params.search
          ? {
              OR: [
                { name: { contains: params.search, mode: "insensitive" } },
                { code: { contains: params.search, mode: "insensitive" } }
              ]
            }
          : {})
      };

      const { skip, take } = calculatePagination(params.page, params.limit, 0);
      const orderBy: Prisma.FacultyOrderByWithRelationInput[] = [
        { [params.sortBy]: params.sortOrder },
        { id: "asc" }
      ];

      const [total, rows] = await Promise.all([
        prisma.faculty.count({ where }),
        prisma.faculty.findMany({ where, orderBy, skip, take, select: facultySelect })
      ]);

      return {
        items: rows.map(toFacultyDto),
        total
      };
    },

    async findFacultyById(id: string) {
      const row = await prisma.faculty.findUnique({ where: { id }, select: facultySelect });
      return row ? toFacultyDto(row) : null;
    },

    async createFaculty(data: CreateFacultyData) {
      try {
        const created = await prisma.faculty.create({
          data: {
            name: data.name,
            code: data.code,
            description: data.description,
            isActive: true
          },
          select: facultySelect
        });
        return toFacultyDto(created);
      } catch (error) {
        mapOrganizationPrismaError(error, "faculty");
      }
    },

    async updateFaculty(id: string, data: UpdateFacultyData) {
      try {
        const existing = await prisma.faculty.findUnique({ where: { id }, select: { id: true } });
        if (!existing) {
          throw new AppError(404, "FACULTY_NOT_FOUND", "Faculty could not be found.");
        }

        const updated = await prisma.faculty.update({
          where: { id },
          data: {
            ...(data.name !== undefined ? { name: data.name } : {}),
            ...(data.code !== undefined ? { code: data.code } : {}),
            ...(data.description !== undefined ? { description: data.description } : {})
          },
          select: facultySelect
        });
        return toFacultyDto(updated);
      } catch (error) {
        mapOrganizationPrismaError(error, "faculty");
      }
    },

    async archiveFaculty(id: string) {
      try {
        const archived = await prisma.$transaction(async (tx) => {
          const locked = await tx.$queryRaw<Array<{ id: string; is_active: boolean }>>`
            SELECT "id", "is_active" FROM "faculties" WHERE "id" = ${id} FOR UPDATE
          `;
          const faculty = locked[0];
          if (!faculty) {
            throw new AppError(404, "FACULTY_NOT_FOUND", "Faculty could not be found.");
          }

          if (faculty.is_active) {
            const activeDepartmentsCount = await tx.department.count({
              where: { facultyId: id, isActive: true }
            });
            if (activeDepartmentsCount > 0) {
              throw new AppError(
                409,
                "FACULTY_HAS_ACTIVE_DEPARTMENTS",
                "This faculty contains active departments. Archive or move those departments before archiving the faculty."
              );
            }

            return tx.faculty.update({
              where: { id },
              data: { isActive: false },
              select: facultySelect
            });
          }

          return tx.faculty.findUniqueOrThrow({ where: { id }, select: facultySelect });
        });

        return toFacultyDto(archived);
      } catch (error) {
        mapOrganizationPrismaError(error, "faculty");
      }
    },

    async restoreFaculty(id: string) {
      try {
        const existing = await prisma.faculty.findUnique({ where: { id }, select: { id: true } });
        if (!existing) {
          throw new AppError(404, "FACULTY_NOT_FOUND", "Faculty could not be found.");
        }

        const restored = await prisma.faculty.update({
          where: { id },
          data: { isActive: true },
          select: facultySelect
        });
        return toFacultyDto(restored);
      } catch (error) {
        mapOrganizationPrismaError(error, "faculty");
      }
    },

    async listDepartments(params: DepartmentListParams) {
      const where: Prisma.DepartmentWhereInput = {
        ...(params.status === "active" ? { isActive: true } : {}),
        ...(params.status === "archived" ? { isActive: false } : {}),
        ...(params.facultyId ? { facultyId: params.facultyId } : {}),
        ...(params.search
          ? {
              OR: [
                { name: { contains: params.search, mode: "insensitive" } },
                { code: { contains: params.search, mode: "insensitive" } },
                { faculty: { name: { contains: params.search, mode: "insensitive" } } }
              ]
            }
          : {})
      };

      const { skip, take } = calculatePagination(params.page, params.limit, 0);
      const orderBy: Prisma.DepartmentOrderByWithRelationInput[] = [
        { [params.sortBy]: params.sortOrder },
        { id: "asc" }
      ];

      const [total, rows] = await Promise.all([
        prisma.department.count({ where }),
        prisma.department.findMany({ where, orderBy, skip, take, select: departmentSelect })
      ]);

      return {
        items: rows.map(toDepartmentDto),
        total
      };
    },

    async findDepartmentById(id: string) {
      const row = await prisma.department.findUnique({ where: { id }, select: departmentSelect });
      return row ? toDepartmentDto(row) : null;
    },

    async createDepartment(data: CreateDepartmentData) {
      try {
        const created = await prisma.$transaction(async (tx) => {
          await assertActiveFacultyLocked(tx, data.facultyId);

          return tx.department.create({
            data: {
              name: data.name,
              code: data.code,
              facultyId: data.facultyId,
              description: data.description,
              isActive: true
            },
            select: departmentSelect
          });
        });

        return toDepartmentDto(created);
      } catch (error) {
        mapOrganizationPrismaError(error, "department");
      }
    },

    async updateDepartment(id: string, data: UpdateDepartmentData) {
      try {
        const updated = await prisma.$transaction(async (tx) => {
          const lockedDept = await tx.$queryRaw<Array<{ id: string; faculty_id: string }>>`
            SELECT "id", "faculty_id" FROM "departments" WHERE "id" = ${id} FOR UPDATE
          `;
          const current = lockedDept[0];
          if (!current) {
            throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Department could not be found.");
          }

          if (data.facultyId !== undefined && data.facultyId !== current.faculty_id) {
            const totalStaff = await tx.academicStaff.count({ where: { departmentId: id } });
            if (totalStaff > 0) {
              throw new AppError(
                409,
                "DEPARTMENT_REASSIGNMENT_BLOCKED",
                "This department has linked academic staff records and cannot be reassigned to another faculty."
              );
            }

            await assertActiveFacultyLocked(tx, data.facultyId);
          }

          return tx.department.update({
            where: { id },
            data: {
              ...(data.name !== undefined ? { name: data.name } : {}),
              ...(data.code !== undefined ? { code: data.code } : {}),
              ...(data.facultyId !== undefined ? { facultyId: data.facultyId } : {}),
              ...(data.description !== undefined ? { description: data.description } : {})
            },
            select: departmentSelect
          });
        });

        return toDepartmentDto(updated);
      } catch (error) {
        mapOrganizationPrismaError(error, "department");
      }
    },

    async archiveDepartment(id: string) {
      try {
        const archived = await prisma.$transaction(async (tx) => {
          const lockedDept = await tx.$queryRaw<Array<{ id: string; is_active: boolean }>>`
            SELECT "id", "is_active" FROM "departments" WHERE "id" = ${id} FOR UPDATE
          `;
          const dept = lockedDept[0];
          if (!dept) {
            throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Department could not be found.");
          }

          if (dept.is_active) {
            const currentStaffCount = await tx.academicStaff.count({
              where: {
                departmentId: id,
                user: { status: { in: [UserStatus.ACTIVE, UserStatus.INVITED] } }
              }
            });

            if (currentStaffCount > 0) {
              throw new AppError(
                409,
                "DEPARTMENT_HAS_CURRENT_STAFF",
                "This department has active or invited academic staff assignments and cannot be archived."
              );
            }

            return tx.department.update({
              where: { id },
              data: { isActive: false },
              select: departmentSelect
            });
          }

          return tx.department.findUniqueOrThrow({ where: { id }, select: departmentSelect });
        });

        return toDepartmentDto(archived);
      } catch (error) {
        mapOrganizationPrismaError(error, "department");
      }
    },

    async restoreDepartment(id: string) {
      try {
        const restored = await prisma.$transaction(async (tx) => {
          const lockedDept = await tx.$queryRaw<Array<{ id: string; faculty_id: string }>>`
            SELECT "id", "faculty_id" FROM "departments" WHERE "id" = ${id} FOR UPDATE
          `;
          const dept = lockedDept[0];
          if (!dept) {
            throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Department could not be found.");
          }

          const lockedFaculty = await tx.$queryRaw<Array<{ id: string; is_active: boolean }>>`
            SELECT "id", "is_active" FROM "faculties" WHERE "id" = ${dept.faculty_id} FOR UPDATE
          `;
          const parentFaculty = lockedFaculty[0];
          if (!parentFaculty || !parentFaculty.is_active) {
            throw new AppError(
              409,
              "FACULTY_ARCHIVED",
              "Restore the parent faculty before restoring this department."
            );
          }

          return tx.department.update({
            where: { id },
            data: { isActive: true },
            select: departmentSelect
          });
        });

        return toDepartmentDto(restored);
      } catch (error) {
        mapOrganizationPrismaError(error, "department");
      }
    }
  };
}
