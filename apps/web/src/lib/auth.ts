import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { routes } from "@/config/routes";
import { getServerApiBaseUrl } from "@/lib/server-api-url";
import type { AuthRole, AuthUser } from "@/features/auth/types";
import type { ApiSuccessResponse } from "@/types/api";

const API_INTERNAL_URL = getServerApiBaseUrl();

export function getDashboardHomeForRole(role: AuthRole): string {
  return role === "ADMIN" ? routes.admin.overview : routes.dashboard.overview;
}

/**
 * Validates the current browser session server-side against the trusted Express API.
 * Fails closed (returns null) if no session cookie exists, Express rejects the session,
 * or Express is unreachable.
 */
export async function getServerSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();

  const hasSessionCookie =
    cookieStore.has("__Host-aspras_session") ||
    cookieStore.has(process.env.SESSION_COOKIE_NAME ?? "aspras_session");

  if (!hasSessionCookie || !cookieHeader) {
    return null;
  }

  try {
    const response = await fetch(`${API_INTERNAL_URL}/api/v1/auth/me`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Cookie: cookieHeader
      },
      cache: "no-store",
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as ApiSuccessResponse<{ user: AuthUser }>;
    if (!payload.success || !payload.data?.user || payload.data.user.status !== "ACTIVE") {
      return null;
    }

    return payload.data.user;
  } catch {
    return null;
  }
}

/**
 * Server-side route protection helper for protected portal layouts and pages.
 * Redirects unauthenticated visitors to /login and wrong-role users to their authorized portal.
 */
export async function requireServerRole(requiredRole: AuthRole): Promise<AuthUser> {
  const user = await getServerSessionUser();
  if (!user) {
    redirect(routes.login);
  }
  if (user.role !== requiredRole) {
    redirect(getDashboardHomeForRole(user.role));
  }
  return user;
}
