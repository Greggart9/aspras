import type { ApiPaginatedResponse, ApiSuccessResponse } from "@/types/api";
import type {
  AdminPublicationDetail,
  AdminPublicationListItem,
  AdminPublicationListParams,
  AdminPublicationSummary,
  DuplicateCheckResult,
  InternalAuthorOption,
  PublicationMutationPayload,
  StaffPublicationDetail,
  StaffPublicationListItem,
  StaffPublicationListParams,
  StaffPublicationSummary
} from "@/features/publications/types";
import { apiClient } from "./api-client";

function buildQuery(entries: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(entries)) {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export async function fetchMyPublicationSummary(): Promise<StaffPublicationSummary> {
  const res = await apiClient.get<ApiSuccessResponse<StaffPublicationSummary>>(
    "/publications/me/summary"
  );
  return res.data;
}

export async function fetchMyPublications(
  params: StaffPublicationListParams
): Promise<ApiPaginatedResponse<StaffPublicationListItem>> {
  const qs = buildQuery({
    page: params.page,
    limit: params.limit,
    search: params.search?.trim() || undefined,
    status: params.status && params.status !== "all" ? params.status : undefined,
    publicationType: params.publicationType || undefined,
    publicationYear: params.publicationYear,
    relationship: params.relationship && params.relationship !== "all" ? params.relationship : undefined,
    sortBy: params.sortBy,
    sortOrder: params.sortOrder
  });
  return apiClient.get<ApiPaginatedResponse<StaffPublicationListItem>>(`/publications/me${qs}`);
}

export async function fetchMyPublicationDetail(id: string): Promise<StaffPublicationDetail> {
  const res = await apiClient.get<ApiSuccessResponse<StaffPublicationDetail>>(
    `/publications/me/${id}`
  );
  return res.data;
}

export async function createPublicationDraft(
  payload: PublicationMutationPayload
): Promise<StaffPublicationDetail> {
  const res = await apiClient.post<ApiSuccessResponse<StaffPublicationDetail>>(
    "/publications/me",
    payload
  );
  return res.data;
}

export async function updateMyPublication(
  id: string,
  payload: Partial<PublicationMutationPayload>
): Promise<StaffPublicationDetail> {
  const res = await apiClient.patch<ApiSuccessResponse<StaffPublicationDetail>>(
    `/publications/me/${id}`,
    payload
  );
  return res.data;
}

export async function deleteMyPublicationDraft(id: string): Promise<void> {
  await apiClient.delete<void>(`/publications/me/${id}`);
}

export async function submitMyPublication(id: string): Promise<StaffPublicationDetail> {
  const res = await apiClient.post<ApiSuccessResponse<StaffPublicationDetail>>(
    `/publications/me/${id}/submit`
  );
  return res.data;
}

export async function fetchInternalAuthorOptions(
  search?: string
): Promise<InternalAuthorOption[]> {
  const qs = buildQuery({ search: search?.trim() || undefined, limit: 25 });
  const res = await apiClient.get<ApiSuccessResponse<InternalAuthorOption[]>>(
    `/publications/authors/options${qs}`
  );
  return res.data;
}

export async function checkPublicationDuplicatesRequest(payload: {
  title?: string;
  publicationYear?: number | null;
  doi?: string | null;
  excludePublicationId?: string;
}): Promise<DuplicateCheckResult> {
  const res = await apiClient.post<ApiSuccessResponse<DuplicateCheckResult>>(
    "/publications/me/duplicate-check",
    payload
  );
  return res.data;
}

export async function fetchAdminPublicationSummary(): Promise<AdminPublicationSummary> {
  const res = await apiClient.get<ApiSuccessResponse<AdminPublicationSummary>>(
    "/publications/admin/summary"
  );
  return res.data;
}

export async function fetchAdminPublications(
  params: AdminPublicationListParams
): Promise<ApiPaginatedResponse<AdminPublicationListItem>> {
  const qs = buildQuery({
    page: params.page,
    limit: params.limit,
    search: params.search?.trim() || undefined,
    status: params.status,
    publicationType: params.publicationType || undefined,
    publicationYear: params.publicationYear,
    facultyId: params.facultyId || undefined,
    departmentId: params.departmentId || undefined,
    sortBy: params.sortBy,
    sortOrder: params.sortOrder
  });
  return apiClient.get<ApiPaginatedResponse<AdminPublicationListItem>>(`/publications/admin${qs}`);
}

export async function fetchAdminPublicationDetail(id: string): Promise<AdminPublicationDetail> {
  const res = await apiClient.get<ApiSuccessResponse<AdminPublicationDetail>>(
    `/publications/admin/${id}`
  );
  return res.data;
}

export async function verifyAdminPublication(
  id: string,
  payload: { expectedRevision: number; notes: string | null }
): Promise<AdminPublicationDetail> {
  const res = await apiClient.post<ApiSuccessResponse<AdminPublicationDetail>>(
    `/publications/admin/${id}/verify`,
    payload
  );
  return res.data;
}

export async function rejectAdminPublication(
  id: string,
  payload: { expectedRevision: number; reason: string }
): Promise<AdminPublicationDetail> {
  const res = await apiClient.post<ApiSuccessResponse<AdminPublicationDetail>>(
    `/publications/admin/${id}/reject`,
    payload
  );
  return res.data;
}
