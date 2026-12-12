import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { env } from "../config/env";
import { AppError, formatZodIssues } from "../utils/api-error";
import { sendError } from "../utils/api-response";

export { notFoundHandler } from "./not-found";

interface BodyParserError extends Error {
  status?: number;
  type?: string;
}

function isBodyParserError(err: unknown): err is BodyParserError {
  return err instanceof Error && ("type" in err || "status" in err);
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  void _next;

  if (res.headersSent) {
    return;
  }

  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    sendError(
      res,
      400,
      "VALIDATION_ERROR",
      "Please check the submitted information.",
      formatZodIssues(err)
    );
    return;
  }

  if (err instanceof SyntaxError && "body" in err) {
    sendError(res, 400, "INVALID_JSON", "Malformed JSON request payload.");
    return;
  }

  if (isBodyParserError(err) && (err.type === "entity.too.large" || err.status === 413)) {
    sendError(res, 413, "PAYLOAD_TOO_LARGE", "Request payload exceeds the allowed size limit.");
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case "P2002": {
        const target = Array.isArray(err.meta?.target) ? err.meta.target : undefined;
        sendError(
          res,
          409,
          "CONFLICT",
          "A record with the same unique identifier already exists.",
          target ? { fields: target } : undefined
        );
        return;
      }
      case "P2003":
        sendError(
          res,
          409,
          "FOREIGN_KEY_CONFLICT",
          "The operation violates a required record relationship."
        );
        return;
      case "P2025":
        sendError(res, 404, "NOT_FOUND", "The requested record could not be found.");
        return;
      case "P1001":
      case "P1002":
        sendError(res, 503, "SERVICE_UNAVAILABLE", "Database service is temporarily unavailable.");
        return;
      default:
        break;
    }
  }

  if (
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientRustPanicError
  ) {
    if (env.NODE_ENV !== "test") {
      console.error("Database connectivity error:", {
        requestId: res.locals.requestId,
        name: err.name
      });
    }
    sendError(res, 503, "SERVICE_UNAVAILABLE", "Database service is temporarily unavailable.");
    return;
  }

  if (env.NODE_ENV !== "test") {
    console.error("Unhandled API error:", {
      requestId: res.locals.requestId,
      name: err instanceof Error ? err.name : "UnknownError",
      message: err instanceof Error ? err.message : String(err)
    });
  }

  sendError(res, 500, "INTERNAL_SERVER_ERROR", "An unexpected server error occurred.");
}
