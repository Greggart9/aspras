import type { ApiSuccessResponse } from "@/types/api";
import type {
  PublicPublicationDetail,
  PublicPublicationDirectoryParams,
  PublicPublicationDirectoryResponse,
  PublicPublicationFilterOptions
} from "@/features/publications/public-types";
import { getServerApiBaseUrl } from "@/lib/server-api-url";
import { apiClient } from "./api-client";

export function buildPublicPublicationApiQueryString(
  params: PublicPublicationDirectoryParams
): string {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.type) qs.set("type", params.type);
  if (params.year !== undefined) {
    qs.set("year", String(params.year));
  } else {
    if (params.fromYear !== undefined) qs.set("fromYear", String(params.fromYear));
    if (params.toYear !== undefined) qs.set("toYear", String(params.toYear));
  }
  if (params.facultyId) qs.set("facultyId", params.facultyId);
  if (params.departmentId) qs.set("departmentId", params.departmentId);
  if (params.authorId) qs.set("authorId", params.authorId);
  if (params.researchArea) qs.set("researchArea", params.researchArea);
  if (params.sort) qs.set("sort", params.sort);
  if (params.page && params.page > 1) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  return qs.toString();
}

export async function fetchPublicPublicationDirectory(
  params: PublicPublicationDirectoryParams
): Promise<PublicPublicationDirectoryResponse> {
  const qs = buildPublicPublicationApiQueryString(params);
  const path = qs ? `/public/publications?${qs}` : "/public/publications";
  const response =
    await apiClient.get<ApiSuccessResponse<PublicPublicationDirectoryResponse>>(path);
  return response.data;
}

export async function fetchPublicPublicationFilters(): Promise<PublicPublicationFilterOptions> {
  const response = await apiClient.get<ApiSuccessResponse<PublicPublicationFilterOptions>>(
    "/public/publications/filters"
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
      signal: AbortSignal.timeout(5000)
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

export async function fetchServerPublicPublicationDirectory(
  params: PublicPublicationDirectoryParams
): Promise<
  { ok: true; data: PublicPublicationDirectoryResponse } | { ok: false; status: number | null }
> {
  const qs = buildPublicPublicationApiQueryString(params);
  return serverPublicGet<PublicPublicationDirectoryResponse>(
    qs ? `/public/publications?${qs}` : "/public/publications"
  );
}

export async function fetchServerPublicPublicationFilters(): Promise<
  { ok: true; data: PublicPublicationFilterOptions } | { ok: false; status: number | null }
> {
  return serverPublicGet<PublicPublicationFilterOptions>("/public/publications/filters");
}

export async function fetchServerPublicPublicationDetail(
  id: string
): Promise<{ ok: true; data: PublicPublicationDetail } | { ok: false; status: number | null }> {
  return serverPublicGet<PublicPublicationDetail>(
    `/public/publications/${encodeURIComponent(id)}`
  );
}
