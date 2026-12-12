import type {
  Department,
  DepartmentListQueryParams,
  DepartmentPayload,
  OrganizationSummary
} from "@/features/departments/types";
import { apiClient } from "@/services/api-client";
import type { ApiPaginatedResponse, ApiSuccessResponse } from "@/types/api";

function buildQuery(params: DepartmentListQueryParams): string {
  const searchParams = new URLSearchParams();
  if (params.page) searchParams.set("page", String(params.page));
  if (params.limit) searchParams.set("limit", String(params.limit));
  if (params.search?.trim()) searchParams.set("search", params.search.trim());
  if (params.facultyId) searchParams.set("facultyId", params.facultyId);
  if (params.status && params.status !== "all") searchParams.set("status", params.status);
  if (params.sortBy) searchParams.set("sortBy", params.sortBy);
  if (params.sortOrder) searchParams.set("sortOrder", params.sortOrder);
  const query = searchParams.toString();
  return query ? `?${query}` : "";
}

export async function getOrganizationSummary(signal?: AbortSignal): Promise<OrganizationSummary> {
  const res = await apiClient.get<ApiSuccessResponse<OrganizationSummary>>(
    "/departments/summary",
    { signal }
  );
  return res.data;
}

export async function listDepartments(
  params: DepartmentListQueryParams = {},
  signal?: AbortSignal
): Promise<ApiPaginatedResponse<Department>> {
  return apiClient.get<ApiPaginatedResponse<Department>>(`/departments${buildQuery(params)}`, {
    signal
  });
}

export async function getDepartment(id: string, signal?: AbortSignal): Promise<Department> {
  const res = await apiClient.get<ApiSuccessResponse<Department>>(`/departments/${id}`, { signal });
  return res.data;
}

export async function createDepartment(payload: DepartmentPayload): Promise<Department> {
  const res = await apiClient.post<ApiSuccessResponse<Department>>("/departments", payload);
  return res.data;
}

export async function updateDepartment(
  id: string,
  payload: Partial<DepartmentPayload>
): Promise<Department> {
  const res = await apiClient.patch<ApiSuccessResponse<Department>>(`/departments/${id}`, payload);
  return res.data;
}

export async function archiveDepartment(id: string): Promise<Department> {
  const res = await apiClient.post<ApiSuccessResponse<Department>>(`/departments/${id}/archive`);
  return res.data;
}

export async function restoreDepartment(id: string): Promise<Department> {
  const res = await apiClient.post<ApiSuccessResponse<Department>>(`/departments/${id}/restore`);
  return res.data;
}
