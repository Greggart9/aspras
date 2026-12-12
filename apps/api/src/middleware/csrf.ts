import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { AppError } from "../utils/api-error";
import { parseCookieHeader, timingSafeStringEqual } from "../utils/crypto";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function isMultipartUploadRoute(req: Request): boolean {
  const method = req.method.toUpperCase();
  const normalizedPath = req.path.replace(/\/+$/, "");
  return method === "PUT" && normalizedPath === "/staff/me/photo";
}

function extractOrigin(urlValue: string): string | null {
  try {
    return new URL(urlValue).origin;
  } catch {
    return null;
  }
}

export function createCsrfProtection(trustedOrigins: readonly string[] = [env.APP_URL, ...env.corsOrigins]) {
  const allowedOrigins = new Set(
    trustedOrigins.map((origin) => extractOrigin(origin)).filter((origin): origin is string => Boolean(origin))
  );

  return function csrfProtection(req: Request, _res: Response, next: NextFunction) {
    if (SAFE_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const fetchSite = req.headers["sec-fetch-site"];
    if (typeof fetchSite === "string" && fetchSite.toLowerCase() === "cross-site") {
      next(new AppError(403, "CSRF_REJECTED", "Cross-site state-changing requests are not permitted."));
      return;
    }

    const originHeader = typeof req.headers.origin === "string" ? req.headers.origin : undefined;
    const refererHeader = typeof req.headers.referer === "string" ? req.headers.referer : undefined;

    if (originHeader) {
      const origin = extractOrigin(originHeader);
      if (!origin || !allowedOrigins.has(origin)) {
        next(new AppError(403, "CSRF_ORIGIN_DENIED", "Request origin is not authorized."));
        return;
      }
    } else if (refererHeader) {
      const refererOrigin = extractOrigin(refererHeader);
      if (!refererOrigin || !allowedOrigins.has(refererOrigin)) {
        next(new AppError(403, "CSRF_ORIGIN_DENIED", "Request referer origin is not authorized."));
        return;
      }
    }

    // Enforce expected content-type when a request body is transmitted
    const contentLength = Number(req.headers["content-length"] ?? "0");
    const hasBody = contentLength > 0 || Boolean(req.headers["transfer-encoding"]);
    if (hasBody) {
      const contentType = String(req.headers["content-type"] ?? "").toLowerCase();
      const allowsMultipart = isMultipartUploadRoute(req);
      const isJson = contentType.includes("application/json");
      const isMultipart = allowsMultipart && contentType.includes("multipart/form-data");

      if (!isJson && !isMultipart) {
        next(
          new AppError(
            415,
            "UNSUPPORTED_MEDIA_TYPE",
            allowsMultipart
              ? "Profile photograph uploads must use multipart/form-data."
              : "State-changing requests with a body must use application/json."
          )
        );
        return;
      }
    }

    // Double-submit token verification whenever a session cookie is present
    const cookies = parseCookieHeader(req.headers.cookie);
    const hasSessionCookie = Boolean(cookies[env.SESSION_COOKIE_NAME]);
    if (hasSessionCookie) {
      const cookieToken = cookies[env.CSRF_COOKIE_NAME];
      const headerValue = req.headers["x-csrf-token"];
      const headerToken = Array.isArray(headerValue) ? headerValue[0] : headerValue;

      if (
        !cookieToken ||
        !headerToken ||
        cookieToken.length < 32 ||
        !timingSafeStringEqual(cookieToken, headerToken)
      ) {
        next(
          new AppError(
            403,
            "CSRF_TOKEN_INVALID",
            "Missing or invalid CSRF protection token."
          )
        );
        return;
      }
    }

    next();
  };
}
