import type { ApiSuccessResponse } from "@/types/api";
import type {
  AdminAnalyticsFilterOptions,
  AdminCollaborationAnalyticsResponse,
  AdminDashboardSummary,
  AdminIntelligenceCoverageResponse,
  AdminResearchAnalyticsParams,
  AdminResearchAnalyticsResponse,
  AdminResearchAreasAnalyticsResponse,
  AdminStaffAnalyticsParams,
  AdminStaffAnalyticsResponse,
  StaffAnalyticsFilterParams,
  StaffAnalyticsResponse,
  StaffDashboardSummary
} from "@/features/analytics/types";
import { ApiError, apiClient } from "./api-client";

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? "/api/v1").replace(/\/+$/, "");

function buildQuerySuffix(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      qs.set(key, String(value));
    }
  }
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : "";
}

export async function fetchStaffDashboardSummary(): Promise<StaffDashboardSummary> {
  const response = await apiClient.get<ApiSuccessResponse<StaffDashboardSummary>>(
    "/staff/me/dashboard"
  );
  return response.data;
}

export async function fetchStaffAnalytics(
  params: StaffAnalyticsFilterParams
): Promise<StaffAnalyticsResponse> {
  const suffix = buildQuerySuffix({
    startYear: params.startYear,
    endYear: params.endYear
  });
  const response = await apiClient.get<ApiSuccessResponse<StaffAnalyticsResponse>>(
    `/staff/me/analytics${suffix}`
  );
  return response.data;
}

export async function fetchAdminDashboardSummary(): Promise<AdminDashboardSummary> {
  const response = await apiClient.get<ApiSuccessResponse<AdminDashboardSummary>>(
    "/admin/dashboard"
  );
  return response.data;
}

export async function fetchAdminAnalyticsFilterOptions(): Promise<AdminAnalyticsFilterOptions> {
  const response = await apiClient.get<ApiSuccessResponse<AdminAnalyticsFilterOptions>>(
    "/admin/analytics/filters"
  );
  return response.data;
}

export async function fetchAdminStaffAnalytics(
  params: AdminStaffAnalyticsParams
): Promise<AdminStaffAnalyticsResponse> {
  const suffix = buildQuerySuffix({
    facultyId: params.facultyId,
    departmentId: params.departmentId,
    rank: params.rank,
    accountStatus: params.accountStatus && params.accountStatus !== "all" ? params.accountStatus : undefined
  });
  const response = await apiClient.get<ApiSuccessResponse<AdminStaffAnalyticsResponse>>(
    `/admin/analytics/staff${suffix}`
  );
  return response.data;
}

export async function fetchAdminResearchAnalytics(
  params: AdminResearchAnalyticsParams
): Promise<AdminResearchAnalyticsResponse> {
  const suffix = buildQuerySuffix({
    startYear: params.startYear,
    endYear: params.endYear,
    facultyId: params.facultyId,
    departmentId: params.departmentId,
    rank: params.rank,
    publicationType: params.publicationType,
    researchAreaId: params.researchAreaId
  });
  const response = await apiClient.get<ApiSuccessResponse<AdminResearchAnalyticsResponse>>(
    `/admin/analytics/research${suffix}`
  );
  return response.data;
}

export async function fetchAdminResearchAreasAnalytics(
  params: AdminResearchAnalyticsParams
): Promise<AdminResearchAreasAnalyticsResponse> {
  const suffix = buildQuerySuffix({
    startYear: params.startYear,
    endYear: params.endYear,
    facultyId: params.facultyId,
    departmentId: params.departmentId,
    rank: params.rank,
    publicationType: params.publicationType
  });
  const response = await apiClient.get<ApiSuccessResponse<AdminResearchAreasAnalyticsResponse>>(
    `/admin/analytics/research-areas${suffix}`
  );
  return response.data;
}

export async function fetchAdminCollaborationAnalytics(
  params: AdminResearchAnalyticsParams
): Promise<AdminCollaborationAnalyticsResponse> {
  const suffix = buildQuerySuffix({
    startYear: params.startYear,
    endYear: params.endYear,
    facultyId: params.facultyId,
    departmentId: params.departmentId,
    rank: params.rank,
    publicationType: params.publicationType,
    researchAreaId: params.researchAreaId
  });
  const response = await apiClient.get<ApiSuccessResponse<AdminCollaborationAnalyticsResponse>>(
    `/admin/analytics/collaboration${suffix}`
  );
  return response.data;
}

export async function fetchAdminIntelligenceCoverage(): Promise<AdminIntelligenceCoverageResponse> {
  const response = await apiClient.get<ApiSuccessResponse<AdminIntelligenceCoverageResponse>>(
    "/admin/analytics/intelligence"
  );
  return response.data;
}

function parseDownloadFilename(
  contentDisposition: string | null,
  fallback: string
): string {
  if (!contentDisposition) return fallback;
  const match = /filename="([^"]+)"/i.exec(contentDisposition);
  return match?.[1] ?? fallback;
}

export async function downloadAnalyticsCsv(
  apiRelativePath: string,
  fallbackFilename: string
): Promise<{ filename: string; rowCount: number; truncated: boolean }> {
  const normalizedPath = apiRelativePath.startsWith("/")
    ? apiRelativePath
    : `/${apiRelativePath}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: {
        Accept: "text/csv, application/json"
      }
    });
  } catch {
    throw new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message: "Unable to download the report right now. Check your connection and try again."
    });
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => undefined);
    if (
      payload &&
      typeof payload === "object" &&
      "error" in payload &&
      payload.error &&
      typeof payload.error === "object"
    ) {
      const err = payload.error as { code?: unknown; message?: unknown; details?: unknown };
      throw new ApiError({
        status: response.status,
        code: typeof err.code === "string" ? err.code : "HTTP_ERROR",
        message: typeof err.message === "string" ? err.message : "Failed to export CSV report.",
        details: err.details
      });
    }
    throw new ApiError({
      status: response.status,
      code: "HTTP_ERROR",
      message: `Export failed with HTTP status ${response.status}.`
    });
  }

  const blob = await response.blob();
  const filename = parseDownloadFilename(
    response.headers.get("content-disposition"),
    fallbackFilename
  );
  const rowCount = Number(response.headers.get("x-export-row-count") ?? "0") || 0;
  const truncated = response.headers.get("x-export-truncated") === "true";

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }

  return { filename, rowCount, truncated };
}
