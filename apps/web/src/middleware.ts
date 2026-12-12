import { NextResponse, type NextRequest } from "next/server";

const API_INTERNAL_URL = (process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4000").replace(/\/+$/, "");

const SESSION_COOKIE_CANDIDATES = [
  "__Host-aspras_session",
  process.env.SESSION_COOKIE_NAME ?? "aspras_session"
];

interface AuthMeEnvelope {
  success?: boolean;
  data?: {
    user?: {
      role?: "STAFF" | "ADMIN";
      status?: string;
    };
  };
}

function redirectToLogin(request: NextRequest) {
  const loginUrl = new URL("/login", request.url);
  const requestedPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  if (requestedPath.startsWith("/") && !requestedPath.startsWith("//")) {
    loginUrl.searchParams.set("next", requestedPath);
  }
  return NextResponse.redirect(loginUrl);
}

/**
 * Authoritative route guard for protected portals (/dashboard/* and /admin/*).
 * Validates the session cookie against Express (/api/v1/auth/me) BEFORE Next.js renders
 * any protected layout or page RSC payload, preventing parallel layout/page data leaks
 * and unauthenticated UI flashes. Express independently enforces auth/authz on all API endpoints.
 */
export async function middleware(request: NextRequest) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const hasSessionCookie = SESSION_COOKIE_CANDIDATES.some((name) =>
    Boolean(request.cookies.get(name)?.value)
  );

  if (!hasSessionCookie || !cookieHeader) {
    return redirectToLogin(request);
  }

  const requiredRole = request.nextUrl.pathname.startsWith("/admin") ? "ADMIN" : "STAFF";

  try {
    const response = await fetch(`${API_INTERNAL_URL}/api/v1/auth/me`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Cookie: cookieHeader
      },
      cache: "no-store",
      signal: AbortSignal.timeout(4000)
    });

    if (!response.ok) {
      return redirectToLogin(request);
    }

    const payload = (await response.json()) as AuthMeEnvelope;
    const user = payload.data?.user;

    if (!payload.success || !user || user.status !== "ACTIVE") {
      return redirectToLogin(request);
    }

    if (user.role !== requiredRole) {
      const targetHome = user.role === "ADMIN" ? "/admin" : "/dashboard";
      return NextResponse.redirect(new URL(targetHome, request.url));
    }

    return NextResponse.next();
  } catch {
    // Fail closed if Express cannot validate the session
    return redirectToLogin(request);
  }
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*"]
};
