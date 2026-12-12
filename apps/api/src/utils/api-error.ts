import type { ZodError } from "zod";
import type { ApiValidationErrorDetail } from "../types/api";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function formatZodIssues(error: ZodError, source?: "body" | "query" | "params"): ApiValidationErrorDetail[] {
  return error.issues.map((issue) => {
    const path = issue.path.map(String).join(".");
    const field = source ? (path ? `${source}.${path}` : source) : path || "request";
    return {
      field,
      message: issue.message,
      code: issue.code
    };
  });
}

export function badRequest(message: string, details?: unknown, code = "BAD_REQUEST") {
  return new AppError(400, code, message, details);
}

export function validationError(message: string, details: ApiValidationErrorDetail[]) {
  return new AppError(400, "VALIDATION_ERROR", message, details);
}

export function unauthorized(message = "Authentication is required") {
  return new AppError(401, "UNAUTHORIZED", message);
}

export function forbidden(message = "You do not have permission to perform this action") {
  return new AppError(403, "FORBIDDEN", message);
}

export function notFound(message = "Requested resource was not found") {
  return new AppError(404, "NOT_FOUND", message);
}

export function conflict(message: string, code = "CONFLICT", details?: unknown) {
  return new AppError(409, code, message, details);
}

export function unprocessable(message: string, details?: unknown) {
  return new AppError(422, "UNPROCESSABLE_ENTITY", message, details);
}

export function serviceUnavailable(message = "Required service is currently unavailable", code = "SERVICE_UNAVAILABLE", details?: unknown) {
  return new AppError(503, code, message, details);
}
