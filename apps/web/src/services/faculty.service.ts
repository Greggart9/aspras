import type {
  Faculty,
  FacultyListQueryParams,
  FacultyPayload
} from "@/features/departments/types";
import { apiClient } from "@/services/api-client";
import type { ApiPaginatedResponse, ApiSuccessResponse } from "@/types/api";

function buildQuery(params: FacultyListQueryParams): string {
  const searchParams = new URLSearchParams();
  if (params.page) searchParams.set("page", String(params.page));
  if (params.limit) searchParams.set("limit", String(params.limit));
  if (params.search?.trim()) searchParams.set("search", params.search.trim());
  if (params.status && params.status !== "all") searchParams.set("status", params.status);
  if (params.sortBy) searchParams.set("sortBy", params.sortBy);
  if (params.sortOrder) searchParams.set("sortOrder", params.sortOrder);
  const query = searchParams.toString();
  return query ? `?${query}` : "";
}

export async function listFaculties(
  params: FacultyListQueryParams = {},
  signal?: AbortSignal
): Promise<ApiPaginatedResponse<Faculty>> {
  return apiClient.get<ApiPaginatedResponse<Faculty>>(`/faculties${buildQuery(params)}`, {
    signal
  });
}

export async function getFaculty(id: string, signal?: AbortSignal): Promise<Faculty> {
  const res = await apiClient.get<ApiSuccessResponse<Faculty>>(`/faculties/${id}`, { signal });
  return res.data;
}

export async function createFaculty(payload: FacultyPayload): Promise<Faculty> {
  const res = await apiClient.post<ApiSuccessResponse<Faculty>>("/faculties", payload);
  return res.data;
}

export async function updateFaculty(
  id: string,
  payload: Partial<FacultyPayload>
): Promise<Faculty> {
  const res = await apiClient.patch<ApiSuccessResponse<Faculty>>(`/faculties/${id}`, payload);
  return res.data;
}

export async function archiveFaculty(id: string): Promise<Faculty> {
  const res = await apiClient.post<ApiSuccessResponse<Faculty>>(`/faculties/${id}/archive`);
  return res.data;
}

export async function restoreFaculty(id: string): Promise<Faculty> {
  const res = await apiClient.post<ApiSuccessResponse<Faculty>>(`/faculties/${id}/restore`);
  return res.data;
}
