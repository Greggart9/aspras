import type { ApiSuccessResponse } from "@/types/api";
import type { PublicHomepageData } from "@/features/home/types";
import { getServerApiBaseUrl } from "@/lib/server-api-url";
import { apiClient } from "./api-client";

export async function fetchPublicHomepage(): Promise<PublicHomepageData> {
  const response = await apiClient.get<ApiSuccessResponse<PublicHomepageData>>("/public/home");
  return response.data;
}

/**
 * Trusted server-side fetch for Next.js Server Components using the internal Express URL.
 * Never caches profile-bearing responses and never leaks internal errors to visitors.
 */
export async function fetchServerPublicHomepage(): Promise<
  { ok: true; data: PublicHomepageData } | { ok: false }
> {
  const internalBase = getServerApiBaseUrl();

  try {
    const response = await fetch(`${internalBase}/api/v1/public/home`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(4000)
    });

    if (!response.ok) {
      return { ok: false };
    }

    const payload = (await response.json()) as Partial<ApiSuccessResponse<PublicHomepageData>>;
    if (!payload || payload.success !== true || !payload.data) {
      return { ok: false };
    }

    return { ok: true, data: payload.data };
  } catch {
    return { ok: false };
  }
}
