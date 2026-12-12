import type { OrganizationStatus, SortOrder } from "@/features/departments/types";
import type { AcademicRank, AcademicTitle } from "@/features/staff/constants";

export type StaffAccountStatus = "ACTIVE" | "INVITED" | "INACTIVE";
export type StaffStatusFilter = "all" | StaffAccountStatus;
export type InvitationDeliveryStatus = "NOT_SENT" | "ACCEPTED" | "FAILED";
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

export interface StaffListItem {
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
  status: StaffAccountStatus;
  invitationStatus: InvitationDeliveryStatus;
  avatarUrl: string | null;
  eligibility: StaffManagementEligibility;
  createdAt: string;
  updatedAt: string;
}

export interface StaffDetail extends StaffListItem {
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  lastInvitedAt: string | null;
  lastInvitationAcceptedAt: string | null;
}

export interface StaffSummary {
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

export interface StaffListQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  facultyId?: string;
  departmentId?: string;
  academicRank?: AcademicRank;
  status?: StaffStatusFilter;
  sortBy?: StaffSortField;
  sortOrder?: SortOrder;
}

export interface CreateStaffPayload {
  academicTitle?: AcademicTitle | null;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  email: string;
  staffCode: string;
  departmentId: string;
  academicRank: AcademicRank;
  sendInvitation: boolean;
}

export interface UpdateStaffPayload {
  academicTitle?: AcademicTitle | null;
  firstName?: string;
  middleName?: string | null;
  lastName?: string;
  email?: string;
  staffCode?: string;
  departmentId?: string;
  academicRank?: AcademicRank;
}
