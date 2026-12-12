import type { InvitationDeliveryStatus, UserStatus } from "@prisma/client";
import type { OrganizationStatus, SortOrder } from "../faculties/faculty.types";
import type { AcademicRank, AcademicTitle } from "./staff.constants";

export type StaffSortField =
  | "name"
  | "staffCode"
  | "academicRank"
  | "status"
  | "createdAt"
  | "updatedAt";

export interface StaffDepartmentSummary {
  id: string;
  name: string;
  code: string;
  status: OrganizationStatus;
}

export interface StaffFacultySummary {
  id: string;
  name: string;
  code: string;
  status: OrganizationStatus;
}

export interface StaffManagementEligibility {
  canEditEmail: boolean;
  canResendInvitation: boolean;
  canDeactivate: boolean;
  canReactivate: boolean;
  reactivationBlockedReason: string | null;
  previouslyActivated: boolean;
}

export interface StaffListItemDto {
  id: string;
  userId: string;
  staffCode: string;
  academicTitle: string | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
  displayName: string;
  email: string;
  academicRank: string;
  department: StaffDepartmentSummary;
  faculty: StaffFacultySummary;
  status: UserStatus;
  invitationStatus: InvitationDeliveryStatus;
  avatarUrl: string | null;
  eligibility: StaffManagementEligibility;
  createdAt: string;
  updatedAt: string;
}

export interface StaffDetailDto extends StaffListItemDto {
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  lastInvitedAt: string | null;
  lastInvitationAcceptedAt: string | null;
}

export interface StaffSummaryDto {
  totalStaff: number;
  activeAccounts: number;
  invitedAccounts: number;
  inactiveAccounts: number;
}

export interface StaffInvitationOutcome {
  status: InvitationDeliveryStatus;
  attemptedAt: string | null;
  message: string;
}

export interface StaffListParams {
  page: number;
  limit: number;
  search?: string;
  facultyId?: string;
  departmentId?: string;
  academicRank?: AcademicRank;
  status: "all" | UserStatus;
  sortBy: StaffSortField;
  sortOrder: SortOrder;
}

export interface CreateStaffData {
  academicTitle: AcademicTitle | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
  email: string;
  staffCode: string;
  departmentId: string;
  academicRank: AcademicRank;
}

export interface UpdateStaffData {
  academicTitle?: AcademicTitle | null;
  firstName?: string;
  middleName?: string | null;
  lastName?: string;
  email?: string;
  staffCode?: string;
  departmentId?: string;
  academicRank?: AcademicRank;
}

export interface StaffRepository {
  getSummary(): Promise<StaffSummaryDto>;
  listStaff(params: StaffListParams): Promise<{ items: StaffListItemDto[]; total: number }>;
  findStaffById(id: string): Promise<StaffDetailDto | null>;
  createStaff(data: CreateStaffData): Promise<StaffDetailDto>;
  updateStaff(id: string, data: UpdateStaffData, now: Date): Promise<StaffDetailDto>;
  claimInvitationSend(
    staffId: string,
    cooldownMs: number,
    now: Date
  ): Promise<{ staffId: string; userId: string }>;
  recordInvitationOutcome(input: {
    userId: string;
    status: InvitationDeliveryStatus;
    attemptedAt: Date;
    acceptedAt: Date | null;
  }): Promise<void>;
  deactivateStaff(staffId: string, now: Date): Promise<StaffDetailDto>;
  reactivateStaff(staffId: string, now: Date): Promise<StaffDetailDto>;
}

export function buildStaffDisplayName(parts: {
  academicTitle: string | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
}): string {
  return [parts.academicTitle, parts.firstName, parts.middleName, parts.lastName]
    .map((v) => v?.trim())
    .filter(Boolean)
    .join(" ");
}

export function computeStaffEligibility(input: {
  status: UserStatus;
  emailVerifiedAt: Date | null;
  hasPasswordHash: boolean;
  departmentActive: boolean;
  facultyActive: boolean;
}): StaffManagementEligibility {
  const previouslyActivated = input.emailVerifiedAt !== null && input.hasPasswordHash;
  const canEditEmail =
    !previouslyActivated && (input.status === "INVITED" || input.status === "INACTIVE");
  const canResendInvitation = input.status === "INVITED";
  const canDeactivate = input.status === "ACTIVE" || input.status === "INVITED";

  let reactivationBlockedReason: string | null = null;
  if (input.status === "INACTIVE") {
    if (!input.departmentActive) {
      reactivationBlockedReason =
        "The assigned department is archived. Reassign this staff member to an active department or restore the department before reactivating.";
    } else if (!input.facultyActive) {
      reactivationBlockedReason =
        "The assigned department's parent faculty is archived. Reassign to an active department or restore the faculty before reactivating.";
    }
  }

  const canReactivate = input.status === "INACTIVE" && reactivationBlockedReason === null;

  return {
    canEditEmail,
    canResendInvitation,
    canDeactivate,
    canReactivate,
    reactivationBlockedReason,
    previouslyActivated
  };
}
