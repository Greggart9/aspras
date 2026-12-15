import type { ApiSuccessResponse } from "@/types/api";
import type {
  PublicStaffDirectoryParams,
  PublicStaffDirectoryResponse,
  PublicStaffFilterOptions,
  PublicStaffProfile,
  PublicStaffPublicationsResponse
} from "@/features/staff/public-types";
import { getServerApiBaseUrl } from "@/lib/server-api-url";
import { apiClient } from "./api-client";

export function buildPublicStaffApiQueryString(params: PublicStaffDirectoryParams): string {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.mode === "intelligent") qs.set("mode", "intelligent");
  if (params.facultyId) qs.set("facultyId", params.facultyId);
  if (params.departmentId) qs.set("departmentId", params.departmentId);
  if (params.rank) qs.set("rank", params.rank);
  if (params.specialization?.trim()) qs.set("specialization", params.specialization.trim());
  if (params.researchArea) qs.set("researchArea", params.researchArea);
  if (params.publicationResearchAreaId) {
    qs.set("publicationResearchAreaId", params.publicationResearchAreaId);
  }
  if (params.sort) qs.set("sort", params.sort);
  if (params.page && params.page > 1) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  return qs.toString();
}

export async function fetchPublicStaffDirectory(
  params: PublicStaffDirectoryParams
): Promise<PublicStaffDirectoryResponse> {
  const qs = buildPublicStaffApiQueryString(params);
  const path = qs ? `/public/staff?${qs}` : "/public/staff";
  const response = await apiClient.get<ApiSuccessResponse<PublicStaffDirectoryResponse>>(path);
  return response.data;
}

export async function fetchPublicStaffFilters(): Promise<PublicStaffFilterOptions> {
  const response = await apiClient.get<ApiSuccessResponse<PublicStaffFilterOptions>>(
    "/public/staff/filters"
  );
  return response.data;
}

export async function fetchPublicStaffProfile(id: string): Promise<PublicStaffProfile> {
  const response = await apiClient.get<ApiSuccessResponse<PublicStaffProfile>>(
    `/public/staff/${encodeURIComponent(id)}`
  );
  return response.data;
}

export async function fetchPublicStaffPublications(
  id: string,
  page = 1,
  limit = 6
): Promise<PublicStaffPublicationsResponse> {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) }).toString();
  const response = await apiClient.get<ApiSuccessResponse<PublicStaffPublicationsResponse>>(
    `/public/staff/${encodeURIComponent(id)}/publications?${qs}`
  );
  return response.data;
}

function getInternalApiBase(): string {
  return getServerApiBaseUrl();
}

async function serverPublicGet<T>(
  path: string
): Promise<{ ok: true; data: T } | { ok: false; status: number | null }> {
  try {
    const response = await fetch(`${getInternalApiBase()}/api/v1${path}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000)
    });

    if (!response.ok) {
      return { ok: false, status: response.status };
    }

    const payload = (await response.json()) as Partial<ApiSuccessResponse<T>>;
    if (!payload || payload.success !== true || !payload.data) {
      return { ok: false, status: response.status };
    }

    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, status: null };
  }
}

export async function fetchServerPublicStaffDirectory(
  params: PublicStaffDirectoryParams
): Promise<{ ok: true; data: PublicStaffDirectoryResponse } | { ok: false; status: number | null }> {
  const qs = buildPublicStaffApiQueryString(params);
  return serverPublicGet<PublicStaffDirectoryResponse>(qs ? `/public/staff?${qs}` : "/public/staff");
}

export async function fetchServerPublicStaffFilters(): Promise<
  { ok: true; data: PublicStaffFilterOptions } | { ok: false; status: number | null }
> {
  return serverPublicGet<PublicStaffFilterOptions>("/public/staff/filters");
}

export async function fetchServerPublicStaffProfile(
  id: string
): Promise<{ ok: true; data: PublicStaffProfile } | { ok: false; status: number | null }> {
  return serverPublicGet<PublicStaffProfile>(`/public/staff/${encodeURIComponent(id)}`);
}
