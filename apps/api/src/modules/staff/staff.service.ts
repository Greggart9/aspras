import { InvitationDeliveryStatus } from "@prisma/client";
import { env } from "../../config/env";
import type { PaginationMeta } from "../../types/api";
import { AppError } from "../../utils/api-error";
import { calculatePagination } from "../../utils/pagination";
import {
  NOOP_INTELLIGENCE_HOOKS,
  type IntelligenceHooks
} from "../intelligence/intelligence.orchestrator";
import type { InvitationService } from "../auth/invitation.service";
import { INVITATION_RESEND_COOLDOWN_MS } from "./staff.constants";
import type { CreateStaffInput, StaffListQuery, UpdateStaffInput } from "./staff.schema";
import type {
  StaffDetailDto,
  StaffInvitationOutcome,
  StaffListItemDto,
  StaffRepository,
  StaffSummaryDto
} from "./staff.types";

export interface StaffService {
  getSummary(): Promise<StaffSummaryDto>;
  list(query: StaffListQuery): Promise<{ items: StaffListItemDto[]; meta: PaginationMeta }>;
  getById(id: string): Promise<StaffDetailDto>;
  create(
    input: CreateStaffInput
  ): Promise<{ staff: StaffDetailDto; invitation: StaffInvitationOutcome }>;
  update(id: string, input: UpdateStaffInput): Promise<StaffDetailDto>;
  sendInvitation(
    id: string
  ): Promise<{ staff: StaffDetailDto; invitation: StaffInvitationOutcome }>;
  deactivate(id: string): Promise<StaffDetailDto>;
  reactivate(id: string): Promise<StaffDetailDto>;
}

export function createStaffService(deps: {
  repo: StaffRepository;
  invitationService: InvitationService;
  clock?: () => Date;
  resendCooldownMs?: number;
  intelligenceHooks?: IntelligenceHooks;
}): StaffService {
  const clock = deps.clock ?? (() => new Date());
  const resendCooldownMs = deps.resendCooldownMs ?? INVITATION_RESEND_COOLDOWN_MS;
  const intelligence = deps.intelligenceHooks ?? NOOP_INTELLIGENCE_HOOKS;

  async function dispatchInvitation(userId: string, attemptedAt: Date): Promise<StaffInvitationOutcome> {
    try {
      await deps.invitationService.createAndSendInvitation(userId);
      await deps.repo.recordInvitationOutcome({
        userId,
        status: InvitationDeliveryStatus.ACCEPTED,
        attemptedAt,
        acceptedAt: attemptedAt
      });
      return {
        status: InvitationDeliveryStatus.ACCEPTED,
        attemptedAt: attemptedAt.toISOString(),
        message: "The activation invitation has been submitted for sending."
      };
    } catch (error) {
      await deps.repo.recordInvitationOutcome({
        userId,
        status: InvitationDeliveryStatus.FAILED,
        attemptedAt,
        acceptedAt: null
      });
      if (env.NODE_ENV !== "test") {
        console.error("Staff activation email processing failed:", {
          name: error instanceof Error ? error.name : "UnknownError"
        });
      }
      return {
        status: InvitationDeliveryStatus.FAILED,
        attemptedAt: attemptedAt.toISOString(),
        message: "Unable to send the activation invitation. You can resend it from the staff details page."
      };
    }
  }

  return {
    async getSummary() {
      return deps.repo.getSummary();
    },

    async list(query) {
      const { items, total } = await deps.repo.listStaff(query);
      const { meta } = calculatePagination(query.page, query.limit, total);
      return { items, meta };
    },

    async getById(id) {
      const staff = await deps.repo.findStaffById(id);
      if (!staff) {
        throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff record could not be found.");
      }
      return staff;
    },

    async create(input) {
      // 1. Create User (role=STAFF, status=INVITED) + AcademicStaff atomically in DB first.
      const created = await deps.repo.createStaff({
        academicTitle: input.academicTitle ?? null,
        firstName: input.firstName,
        middleName: input.middleName ?? null,
        lastName: input.lastName,
        email: input.email,
        staffCode: input.staffCode,
        departmentId: input.departmentId,
        academicRank: input.academicRank
      });

      if (!input.sendInvitation) {
        return {
          staff: created,
          invitation: {
            status: InvitationDeliveryStatus.NOT_SENT,
            attemptedAt: null,
            message: "Staff account created without sending an activation invitation."
          }
        };
      }

      // 2. Dispatch activation email outside the DB transaction so email failure never duplicates or rolls back account creation.
      const invitation = await dispatchInvitation(created.userId, clock());
      const refreshed = (await deps.repo.findStaffById(created.id)) ?? created;
      return { staff: refreshed, invitation };
    },

    async update(id, input) {
      return deps.repo.updateStaff(
        id,
        {
          ...(input.academicTitle !== undefined ? { academicTitle: input.academicTitle } : {}),
          ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
          ...(input.middleName !== undefined ? { middleName: input.middleName } : {}),
          ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.staffCode !== undefined ? { staffCode: input.staffCode } : {}),
          ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
          ...(input.academicRank !== undefined ? { academicRank: input.academicRank } : {})
        },
        clock()
      );
    },

    async sendInvitation(id) {
      const now = clock();
      const claimed = await deps.repo.claimInvitationSend(id, resendCooldownMs, now);
      const invitation = await dispatchInvitation(claimed.userId, now);
      const refreshed = await deps.repo.findStaffById(id);
      if (!refreshed) {
        throw new AppError(404, "STAFF_NOT_FOUND", "Academic staff record could not be found.");
      }

      if (invitation.status === InvitationDeliveryStatus.FAILED) {
        throw new AppError(
          503,
          "SERVICE_UNAVAILABLE",
          "Unable to send the activation invitation. Try again."
        );
      }

      return { staff: refreshed, invitation };
    },

    async deactivate(id) {
      const result = await deps.repo.deactivateStaff(id, clock());
      await intelligence.onStaffDeactivated(id).catch(() => undefined);
      return result;
    },

    async reactivate(id) {
      const result = await deps.repo.reactivateStaff(id, clock());
      await intelligence.onStaffReactivated(id).catch(() => undefined);
      return result;
    }
  };
}
