import {
  AccountTokenPurpose,
  InvitationDeliveryStatus,
  Prisma,
  Role,
  UserStatus,
  type PrismaClient
} from "@prisma/client";
import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import { isValidProfilePhotoKey } from "../../integrations/storage/profile-photo.storage";
import { assertActiveDepartmentLocked } from "../departments/department.repository";
import {
  buildStaffDisplayName,
  computeStaffEligibility,
  type CreateStaffData,
  type StaffDetailDto,
  type StaffListItemDto,
  type StaffListParams,
  type StaffRepository,
  type StaffSummaryDto,
  type UpdateStaffData
} from "./staff.types";

const staffDetailSelect = Prisma.validator<Prisma.AcademicStaffSelect>()({
  id: true,
  userId: true,
  staffCode: true,
  academicTitle: true,
  firstName: true,
  middleName: true,
  lastName: true,
  academicRank: true,
  photoUrl: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      email: true,
      role: true,
      status: true,
      passwordHash: true,
      emailVerifiedAt: true,
      lastLoginAt: true,
      invitationStatus: true,
      lastInvitedAt: true,
      lastInvitationAcceptedAt: true
    }
  },
  department: {
    select: {
      id: true,
      name: true,
      code: true,
      isActive: true,
      faculty: {
        select: {
          id: true,
          name: true,
          code: true,
          isActive: true
        }
      }
    }
  }
});

type StaffRow = Prisma.AcademicStaffGetPayload<{ select: typeof staffDetailSelect }>;

function toStaffListItemDto(row: StaffRow): StaffListItemDto {
  const eligibility = computeStaffEligibility({
    status: row.user.status,
    emailVerifiedAt: row.user.emailVerifiedAt,
    hasPasswordHash: Boolean(row.user.passwordHash),
    departmentActive: row.department.isActive,
    facultyActive: row.department.faculty.isActive
  });

  return {
    id: row.id,
    userId: row.userId,
    staffCode: row.staffCode,
    academicTitle: row.academicTitle,
    firstName: row.firstName,
    middleName: row.middleName,
    lastName: row.lastName,
    displayName: buildStaffDisplayName(row),
    email: row.user.email,
    academicRank: row.academicRank,
    department: {
      id: row.department.id,
      name: row.department.name,
      code: row.department.code,
      status: row.department.isActive ? "active" : "archived"
    },
    faculty: {
      id: row.department.faculty.id,
      name: row.department.faculty.name,
      code: row.department.faculty.code,
      status: row.department.faculty.isActive ? "active" : "archived"
    },
    status: row.user.status,
    invitationStatus: row.user.invitationStatus,
    // Private profile photographs are served only via controlled media endpoints (never raw storage keys)
    avatarUrl:
      row.photoUrl && isValidProfilePhotoKey(row.photoUrl)
        ? `/api/v1/staff/${row.id}/photo?v=${row.photoUrl.replace(/[^A-Za-z0-9]/g, "").slice(0, 12)}`
        : null,
    eligibility,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function toStaffDetailDto(row: StaffRow): StaffDetailDto {
  return {
    ...toStaffListItemDto(row),
    emailVerifiedAt: row.user.emailVerifiedAt ? row.user.emailVerifiedAt.toISOString() : null,
    lastLoginAt: row.user.lastLoginAt ? row.user.lastLoginAt.toISOString() : null,
    lastInvitedAt: row.user.lastInvitedAt ? row.user.lastInvitedAt.toISOString() : null,
    lastInvitationAcceptedAt: row.user.lastInvitationAcceptedAt
      ? row.user.lastInvitationAcceptedAt.toISOString()
      : null
  };
}

function mapStaffPrismaError(error: unknown): never {
  if (error instanceof AppError) throw error;

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const targetText = Array.isArray(error.meta?.target)
        ? error.meta.target.join(",").toLowerCase()
        : String(error.meta?.target ?? error.message).toLowerCase();

      if (targetText.includes("email")) {
        throw new AppError(
          409,
          "EMAIL_EXISTS",
          "An account with this institutional email address already exists."
        );
      }
      if (targetText.includes("staff_code") || targetText.includes("staffcode")) {
        throw new AppError(
          409,
          "STAFF_ID_EXISTS",
          "An academic staff record with this staff identifier already exists."
        );
      }
      throw new AppError(409, "CONFLICT", "A conflicting academic staff record already exists.");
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

function buildOrderBy(
  sortBy: StaffListParams["sortBy"],
  sortOrder: StaffListParams["sortOrder"]
): Prisma.AcademicStaffOrderByWithRelationInput[] {
  switch (sortBy) {
    case "name":
      return [{ lastName: sortOrder }, { firstName: sortOrder }, { id: "asc" }];
    case "staffCode":
      return [{ staffCode: sortOrder }, { id: "asc" }];
    case "academicRank":
      return [{ academicRank: sortOrder }, { lastName: "asc" }, { id: "asc" }];
    case "status":
      return [{ user: { status: sortOrder } }, { lastName: "asc" }, { id: "asc" }];
    case "updatedAt":
      return [{ updatedAt: sortOrder }, { id: "asc" }];
    case "createdAt":
    default:
      return [{ createdAt: sortOrder }, { id: "asc" }];
  }
}

export function createPrismaStaffRepository(prisma: PrismaClient): StaffRepository {
  return {
    async getSummary(): Promise<StaffSummaryDto> {
      const baseWhere: Prisma.AcademicStaffWhereInput = { user: { role: Role.STAFF } };
      const [totalStaff, activeAccounts, invitedAccounts, inactiveAccounts] = await Promise.all([
        prisma.academicStaff.count({ where: baseWhere }),
        prisma.academicStaff.count({ where: { user: { role: Role.STAFF, status: UserStatus.ACTIVE } } }),
        prisma.academicStaff.count({ where: { user: { role: Role.STAFF, status: UserStatus.INVITED } } }),
        prisma.academicStaff.count({ where: { user: { role: Role.STAFF, status: UserStatus.INACTIVE } } })
      ]);

      return {
        totalStaff,
        activeAccounts,
        invitedAccounts,
        inactiveAccounts
      };
    },

    async listStaff(params: StaffListParams) {
      const searchTerms = params.search
        ? params.search.split(/\s+/).filter(Boolean)
        : [];

      const where: Prisma.AcademicStaffWhereInput = {
        user: {
          role: Role.STAFF,
          ...(params.status !== "all" ? { status: params.status } : {})
        },
        ...(params.departmentId ? { departmentId: params.departmentId } : {}),
        ...(params.facultyId ? { department: { facultyId: params.facultyId } } : {}),
        ...(params.academicRank ? { academicRank: params.academicRank } : {}),
        ...(searchTerms.length > 0
          ? {
              AND: searchTerms.map((term) => ({
                OR: [
                  { firstName: { contains: term, mode: "insensitive" } },
                  { middleName: { contains: term, mode: "insensitive" } },
                  { lastName: { contains: term, mode: "insensitive" } },
                  { staffCode: { contains: term, mode: "insensitive" } },
                  { user: { email: { contains: term, mode: "insensitive" } } }
                ]
              }))
            }
          : {})
      };

      const { skip, take } = calculatePagination(params.page, params.limit, 0);
      const orderBy = buildOrderBy(params.sortBy, params.sortOrder);

      const [total, rows] = await Promise.all([
        prisma.academicStaff.count({ where }),
        prisma.academicStaff.findMany({
          where,
          orderBy,
          skip,
          take,
          select: staffDetailSelect
        })
      ]);

      return {
        items: rows.map(toStaffListItemDto),
        total
      };
    },

    async findStaffById(id: string) {
      const row = await prisma.academicStaff.findFirst({
        where: { id, user: { role: Role.STAFF } },
        select: staffDetailSelect
      });
      return row ? toStaffDetailDto(row) : null;
    },

    async createStaff(data: CreateStaffData) {
      try {
        const created = await prisma.$transaction(async (tx) => {
          await assertActiveDepartmentLocked(tx, data.departmentId, {
            archivedCode: "DEPARTMENT_NOT_ELIGIBLE"
          });

          const user = await tx.user.create({
            data: {
              email: data.email,
              passwordHash: null,
              role: Role.STAFF,
              status: UserStatus.INVITED,
              invitationStatus: InvitationDeliveryStatus.NOT_SENT
            },
            select: { id: true }
          });

          return tx.academicStaff.create({
            data: {
              userId: user.id,
              staffCode: data.staffCode,
              academicTitle: data.academicTitle,
              firstName: data.firstName,
              middleName: data.middleName,
              lastName: data.lastName,
              departmentId: data.departmentId,
              academicRank: data.academicRank,
              isProfilePublic: false,
              publicEmail: false
            },
            select: staffDetailSelect
          });
        });

        return toStaffDetailDto(created);
      } catch (error) {
        mapStaffPrismaError(error);
      }
    },

    async updateStaff(id: string, data: UpdateStaffData, now: Date) {
      try {
        const updated = await prisma.$transaction(async (tx) => {
          const locked = await tx.$queryRaw<
            Array<{
              staff_id: string;
              user_id: string;
              department_id: string;
              user_email: string;
              user_role: Role;
              user_status: UserStatus;
              email_verified_at: Date | null;
              password_hash: string | null;
            }>
          >`
            SELECT
              s."id" AS "staff_id",
              s."user_id",
              s."department_id",
              u."email" AS "user_email",
              u."role" AS "user_role",
              u."status" AS "user_status",
              u."email_verified_at",
              u."password_hash"
            FROM "academic_staff" s
            INNER JOIN "users" u ON u."id" = s."user_id"
            WHERE s."id" = ${id}
            FOR UPDATE OF s, u
          `;

          const current = locked[0];
          if (!current || current.user_role !== Role.STAFF) {
            throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff record could not be found.");
          }

          if (data.departmentId !== undefined && data.departmentId !== current.department_id) {
            await assertActiveDepartmentLocked(tx, data.departmentId, {
              archivedCode: "DEPARTMENT_NOT_ELIGIBLE"
            });
          }

          const emailChanged =
            data.email !== undefined && data.email.toLowerCase() !== current.user_email.toLowerCase();

          if (emailChanged) {
            const previouslyActivated =
              current.email_verified_at !== null && current.password_hash !== null;
            if (previouslyActivated || current.user_status === UserStatus.ACTIVE) {
              throw new AppError(
                409,
                "STAFF_EMAIL_CHANGE_RESTRICTED",
                "Institutional email cannot be edited after an account has been activated."
              );
            }

            await tx.user.update({
              where: { id: current.user_id },
              data: {
                email: data.email,
                invitationStatus: InvitationDeliveryStatus.NOT_SENT,
                lastInvitedAt: null,
                lastInvitationAcceptedAt: null
              }
            });

            await tx.accountToken.updateMany({
              where: {
                userId: current.user_id,
                purpose: AccountTokenPurpose.ACCOUNT_ACTIVATION,
                consumedAt: null
              },
              data: { consumedAt: now }
            });
          }

          return tx.academicStaff.update({
            where: { id },
            data: {
              ...(data.academicTitle !== undefined ? { academicTitle: data.academicTitle } : {}),
              ...(data.firstName !== undefined ? { firstName: data.firstName } : {}),
              ...(data.middleName !== undefined ? { middleName: data.middleName } : {}),
              ...(data.lastName !== undefined ? { lastName: data.lastName } : {}),
              ...(data.staffCode !== undefined ? { staffCode: data.staffCode } : {}),
              ...(data.departmentId !== undefined ? { departmentId: data.departmentId } : {}),
              ...(data.academicRank !== undefined ? { academicRank: data.academicRank } : {})
            },
            select: staffDetailSelect
          });
        });

        return toStaffDetailDto(updated);
      } catch (error) {
        mapStaffPrismaError(error);
      }
    },

    async claimInvitationSend(staffId: string, cooldownMs: number, now: Date) {
      return prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{
            staff_id: string;
            user_id: string;
            user_role: Role;
            user_status: UserStatus;
            last_invited_at: Date | null;
          }>
        >`
          SELECT
            s."id" AS "staff_id",
            s."user_id",
            u."role" AS "user_role",
            u."status" AS "user_status",
            u."last_invited_at"
          FROM "academic_staff" s
          INNER JOIN "users" u ON u."id" = s."user_id"
          WHERE s."id" = ${staffId}
          FOR UPDATE OF u
        `;

        const row = locked[0];
        if (!row || row.user_role !== Role.STAFF) {
          throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff record could not be found.");
        }

        if (row.user_status !== UserStatus.INVITED) {
          throw new AppError(
            409,
            "STAFF_INVITATION_NOT_ALLOWED",
            "Activation invitations can only be sent to invited academic staff accounts."
          );
        }

        if (row.last_invited_at && now.getTime() - row.last_invited_at.getTime() < cooldownMs) {
          const remainingSeconds = Math.ceil(
            (cooldownMs - (now.getTime() - row.last_invited_at.getTime())) / 1000
          );
          throw new AppError(
            429,
            "INVITATION_RATE_LIMITED",
            `An invitation was recently sent. Wait ${remainingSeconds} seconds before resending.`
          );
        }

        await tx.user.update({
          where: { id: row.user_id },
          data: { lastInvitedAt: now }
        });

        return { staffId: row.staff_id, userId: row.user_id };
      });
    },

    async recordInvitationOutcome({ userId, status, attemptedAt, acceptedAt }) {
      await prisma.user.update({
        where: { id: userId },
        data: {
          invitationStatus: status,
          lastInvitedAt: attemptedAt,
          ...(acceptedAt ? { lastInvitationAcceptedAt: acceptedAt } : {})
        }
      });
    },

    async deactivateStaff(staffId: string, now: Date) {
      const updated = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{
            staff_id: string;
            user_id: string;
            user_role: Role;
            user_status: UserStatus;
          }>
        >`
          SELECT s."id" AS "staff_id", s."user_id", u."role" AS "user_role", u."status" AS "user_status"
          FROM "academic_staff" s
          INNER JOIN "users" u ON u."id" = s."user_id"
          WHERE s."id" = ${staffId}
          FOR UPDATE OF u
        `;

        const row = locked[0];
        if (!row || row.user_role !== Role.STAFF) {
          throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff record could not be found.");
        }

        if (row.user_status === UserStatus.INACTIVE) {
          throw new AppError(
            409,
            "STAFF_ACCOUNT_STATE_CONFLICT",
            "This academic staff account is already inactive."
          );
        }

        await tx.user.update({
          where: { id: row.user_id },
          data: { status: UserStatus.INACTIVE }
        });

        await tx.session.updateMany({
          where: { userId: row.user_id, revokedAt: null },
          data: { revokedAt: now }
        });

        await tx.accountToken.updateMany({
          where: { userId: row.user_id, consumedAt: null },
          data: { consumedAt: now }
        });

        return tx.academicStaff.findUniqueOrThrow({
          where: { id: staffId },
          select: staffDetailSelect
        });
      });

      return toStaffDetailDto(updated);
    },

    async reactivateStaff(staffId: string, now: Date) {
      void now;
      const updated = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{
            staff_id: string;
            user_id: string;
            department_id: string;
            user_role: Role;
            user_status: UserStatus;
            email_verified_at: Date | null;
            password_hash: string | null;
          }>
        >`
          SELECT
            s."id" AS "staff_id",
            s."user_id",
            s."department_id",
            u."role" AS "user_role",
            u."status" AS "user_status",
            u."email_verified_at",
            u."password_hash"
          FROM "academic_staff" s
          INNER JOIN "users" u ON u."id" = s."user_id"
          WHERE s."id" = ${staffId}
          FOR UPDATE OF s, u
        `;

        const row = locked[0];
        if (!row || row.user_role !== Role.STAFF) {
          throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff record could not be found.");
        }

        if (row.user_status !== UserStatus.INACTIVE) {
          throw new AppError(
            409,
            "STAFF_ACCOUNT_STATE_CONFLICT",
            "Only inactive academic staff accounts can be reactivated."
          );
        }

        await assertActiveDepartmentLocked(tx, row.department_id, {
          archivedCode: "STAFF_REACTIVATION_BLOCKED",
          archivedMessage:
            "This staff member's department or parent faculty is archived. Reassign to an active department or restore the organizational unit before reactivating."
        });

        const nextStatus =
          row.email_verified_at !== null && row.password_hash !== null
            ? UserStatus.ACTIVE
            : UserStatus.INVITED;

        await tx.user.update({
          where: { id: row.user_id },
          data: { status: nextStatus }
        });

        return tx.academicStaff.findUniqueOrThrow({
          where: { id: staffId },
          select: staffDetailSelect
        });
      });

      return toStaffDetailDto(updated);
    }
  };
}
