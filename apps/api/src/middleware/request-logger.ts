import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;

function resolveRequestId(headerValue: string | string[] | undefined): string {
  const candidate = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (candidate && SAFE_REQUEST_ID.test(candidate.trim())) {
    return candidate.trim();
  }
  return randomUUID();
}

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const requestId = resolveRequestId(req.headers["x-request-id"]);
  res.locals.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  if (env.NODE_ENV === "test") {
    next();
    return;
  }

  const start = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - start;
    // Log sanitized path without query parameters to avoid capturing sensitive query data
    const pathOnly = req.baseUrl ? `${req.baseUrl}${req.path}` : req.path;
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        requestId,
        method: req.method,
        path: pathOnly,
        statusCode: res.statusCode,
        durationMs
      })
    );
  });

  next();
}
