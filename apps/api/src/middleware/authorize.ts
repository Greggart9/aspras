import type { NextFunction, Request, Response } from "express";
import type { Role } from "@prisma/client";
import { AppError } from "../utils/api-error";

export function authorize(...allowedRoles: Role[]) {
  const allowedSet = new Set<Role>(allowedRoles);

  return function requireRole(req: Request, _res: Response, next: NextFunction) {
    if (!req.auth) {
      next(new AppError(401, "AUTHENTICATION_REQUIRED", "Authentication is required."));
      return;
    }

    if (!allowedSet.has(req.auth.user.role)) {
      next(new AppError(403, "ACCESS_DENIED", "You do not have permission to access this resource."));
      return;
    }

    next();
  };
}

/**
 * Reusable record-level ownership helper for Phase 08+ staff/publication endpoints.
 * Ensures a STAFF principal can access only their own AcademicStaff-owned resources,
 * while ADMIN principals remain permitted.
 */
export function assertSelfOrAdmin(req: Request, ownerStaffId: string): void {
  if (!req.auth) {
    throw new AppError(401, "AUTHENTICATION_REQUIRED", "Authentication is required.");
  }

  if (req.auth.user.role === "ADMIN") {
    return;
  }

  if (!req.auth.user.academicStaffId || req.auth.user.academicStaffId !== ownerStaffId) {
    throw new AppError(403, "ACCESS_DENIED", "You do not have permission to access this record.");
  }
}
