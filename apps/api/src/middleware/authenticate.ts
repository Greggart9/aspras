import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { prisma } from "../config/database";
import { clearCsrfCookie, clearSessionCookie } from "../config/session";
import { createPrismaAuthRepository } from "../modules/auth/auth.repository";
import type { AuthPrincipal } from "../modules/auth/auth.types";
import { createSessionService, type SessionService } from "../modules/auth/session.service";
import { AppError } from "../utils/api-error";
import { parseCookieHeader } from "../utils/crypto";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthPrincipal;
    }
  }
}

export function createAuthenticateMiddleware(sessionService: SessionService) {
  return async function authenticate(req: Request, res: Response, next: NextFunction) {
    const cookies = parseCookieHeader(req.headers.cookie);
    const rawToken = cookies[env.SESSION_COOKIE_NAME];

    const validation = await sessionService.validateSessionToken(rawToken);
    if (!validation.ok) {
      if (rawToken) {
        clearSessionCookie(res);
        clearCsrfCookie(res);
      }

      const message =
        validation.code === "SESSION_EXPIRED"
          ? "Your session has expired. Please sign in again."
          : "Authentication is required.";

      next(new AppError(401, validation.code, message));
      return;
    }

    req.auth = validation.principal;
    next();
  };
}

const defaultSessionService = createSessionService(createPrismaAuthRepository(prisma));
export const authenticate = createAuthenticateMiddleware(defaultSessionService);
