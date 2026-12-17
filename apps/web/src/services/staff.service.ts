import type {
  CreateStaffPayload,
  StaffDetail,
  StaffInvitationOutcome,
  StaffListItem,
  StaffListQueryParams,
  StaffSummary,
  UpdateStaffPayload
} from "@/features/staff/types";
import { apiClient } from "@/services/api-client";
import type { ApiPaginatedResponse, ApiSuccessResponse } from "@/types/api";

function buildQuery(params: StaffListQueryParams): string {
  const searchParams = new URLSearchParams();
  if (params.page) searchParams.set("page", String(params.page));
  if (params.limit) searchParams.set("limit", String(params.limit));
  if (params.search?.trim()) searchParams.set("search", params.search.trim());
  if (params.facultyId) searchParams.set("facultyId", params.facultyId);
  if (params.departmentId) searchParams.set("departmentId", params.departmentId);
  if (params.academicRank) searchParams.set("academicRank", params.academicRank);
  if (params.status && params.status !== "all") searchParams.set("status", params.status);
  if (params.sortBy) searchParams.set("sortBy", params.sortBy);
  if (params.sortOrder) searchParams.set("sortOrder", params.sortOrder);
  const query = searchParams.toString();
  return query ? `?${query}` : "";
}

export async function getStaffSummary(signal?: AbortSignal): Promise<StaffSummary> {
  const res = await apiClient.get<ApiSuccessResponse<StaffSummary>>("/staff/summary", { signal });
  return res.data;
}

export async function listStaff(
  params: StaffListQueryParams = {},
  signal?: AbortSignal
): Promise<ApiPaginatedResponse<StaffListItem>> {
  return apiClient.get<ApiPaginatedResponse<StaffListItem>>(`/staff${buildQuery(params)}`, {
    signal
  });
}

export async function getStaffById(id: string, signal?: AbortSignal): Promise<StaffDetail> {
  const res = await apiClient.get<ApiSuccessResponse<StaffDetail>>(`/staff/${id}`, { signal });
  return res.data;
}

export async function createStaff(
  payload: CreateStaffPayload
): Promise<{ staff: StaffDetail; invitation: StaffInvitationOutcome }> {
  const res = await apiClient.post<
    ApiSuccessResponse<{ staff: StaffDetail; invitation: StaffInvitationOutcome }>
  >("/staff", payload);
  return res.data;
}

export async function updateStaff(id: string, payload: UpdateStaffPayload): Promise<StaffDetail> {
  const res = await apiClient.patch<ApiSuccessResponse<StaffDetail>>(`/staff/${id}`, payload);
  return res.data;
}

export async function sendStaffInvitation(
  id: string
): Promise<{ staff: StaffDetail; invitation: StaffInvitationOutcome }> {
  const res = await apiClient.post<
    ApiSuccessResponse<{ staff: StaffDetail; invitation: StaffInvitationOutcome }>
  >(`/staff/${id}/invite`);
  return res.data;
}

export async function deactivateStaff(id: string): Promise<StaffDetail> {
  const res = await apiClient.post<ApiSuccessResponse<StaffDetail>>(`/staff/${id}/deactivate`);
  return res.data;
}

export async function reactivateStaff(id: string): Promise<StaffDetail> {
  const res = await apiClient.post<ApiSuccessResponse<StaffDetail>>(`/staff/${id}/reactivate`);
  return res.data;
}

export async function uploadStaffPhoto(id: string, file: File): Promise<StaffDetail> {
  const formData = new FormData();
  formData.append("photo", file);
  const res = await apiClient.put<ApiSuccessResponse<StaffDetail>>(`/staff/${id}/photo`, formData, {
    timeoutMs: 20_000
  });
  return res.data;
}

export async function removeStaffPhoto(id: string): Promise<StaffDetail> {
  const res = await apiClient.delete<ApiSuccessResponse<StaffDetail>>(`/staff/${id}/photo`);
  return res.data;
}
