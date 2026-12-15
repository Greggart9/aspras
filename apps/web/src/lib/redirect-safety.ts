export type PortalRole = "STAFF" | "ADMIN";

export function isSafeInternalPath(pathValue: string | null | undefined): pathValue is string {
  if (!pathValue) return false;
  const base = "https://aspras.invalid";
  return (
    pathValue.startsWith("/") &&
    !pathValue.startsWith("//") &&
    !pathValue.includes("\\") &&
    !/\s/.test(pathValue) &&
    new URL(pathValue, base).origin === base
  );
}

export function buildLoginRedirectUrl(
  requestUrl: string,
  pathname: string,
  search: string
): URL {
  const loginUrl = new URL("/login", requestUrl);
  const requestedPath = `${pathname}${search}`;
  if (isSafeInternalPath(requestedPath)) {
    loginUrl.searchParams.set("next", requestedPath);
  }
  return loginUrl;
}

export function getSafeReturnPath(
  nextParam: string | null | undefined,
  role: PortalRole
): string {
  const fallback = role === "ADMIN" ? "/admin" : "/dashboard";
  if (!isSafeInternalPath(nextParam)) {
    return fallback;
  }
  if (
    nextParam.startsWith("/login") ||
    nextParam.startsWith("/activate-account") ||
    nextParam.startsWith("/reset-password")
  ) {
    return fallback;
  }
  if (role === "STAFF" && nextParam.startsWith("/admin")) {
    return fallback;
  }
  if (role === "ADMIN" && nextParam.startsWith("/dashboard")) {
    return fallback;
  }
  return nextParam;
}
