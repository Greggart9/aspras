import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env";
import { AppError, sendError } from "../utils/api-response";

export function notFoundHandler(req: Request, res: Response) {
  sendError(res, 404, "NOT_FOUND", `Route not found: ${req.method} ${req.originalUrl}`);
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  void _next;

  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    sendError(res, 400, "VALIDATION_ERROR", "Request validation failed", err.flatten());
    return;
  }

  if (err instanceof SyntaxError && "body" in err) {
    sendError(res, 400, "INVALID_JSON", "Malformed JSON request payload");
    return;
  }

  if (env.NODE_ENV !== "test") {
    console.error("Unhandled API error:", err);
  }

  sendError(res, 500, "INTERNAL_SERVER_ERROR", "An unexpected error occurred");
}
