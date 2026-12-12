import { Router, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../../config/env";
import { validateRequest } from "../../middleware/validate";
import { normalizeEmail } from "../../utils/normalization";
import { createAuthController } from "./auth.controller";
import {
  activateAccountSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema
} from "./auth.schema";
import type { AuthService } from "./auth.service";
import type { PasswordResetService } from "./password-reset.service";

export interface AuthRateLimitOptions {
  enabled?: boolean;
  loginWindowMs?: number;
  loginLimit?: number;
  forgotWindowMs?: number;
  forgotLimit?: number;
  tokenWindowMs?: number;
  tokenLimit?: number;
}

function createAuthRateLimiter(options: {
  enabled: boolean;
  windowMs: number;
  limit: number;
  keyByEmail?: boolean;
}): RequestHandler {
  if (!options.enabled) {
    return (_req, _res, next) => next();
  }

  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
    keyGenerator(req) {
      const ip = req.ip ?? "unknown";
      if (options.keyByEmail && req.body && typeof req.body === "object" && "email" in req.body) {
        const rawEmail = (req.body as { email?: unknown }).email;
        if (typeof rawEmail === "string" && rawEmail.trim().length > 0) {
          return `${ip}:${normalizeEmail(rawEmail)}`;
        }
      }
      return ip;
    },
    message: {
      success: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many authentication attempts. Please wait before trying again."
      }
    }
  });
}

export function createAuthRouter(deps: {
  authService: AuthService;
  passwordResetService: PasswordResetService;
  authenticate: RequestHandler;
  rateLimitOptions?: AuthRateLimitOptions;
}) {
  const router = Router();
  const controller = createAuthController(deps.authService, deps.passwordResetService);
  const rl = deps.rateLimitOptions ?? {};
  const enabled = rl.enabled ?? env.NODE_ENV !== "test";

  const loginLimiter = createAuthRateLimiter({
    enabled,
    windowMs: rl.loginWindowMs ?? 15 * 60 * 1000,
    limit: rl.loginLimit ?? 10,
    keyByEmail: true
  });

  const forgotLimiter = createAuthRateLimiter({
    enabled,
    windowMs: rl.forgotWindowMs ?? 15 * 60 * 1000,
    limit: rl.forgotLimit ?? 5,
    keyByEmail: true
  });

  const tokenLimiter = createAuthRateLimiter({
    enabled,
    windowMs: rl.tokenWindowMs ?? 15 * 60 * 1000,
    limit: rl.tokenLimit ?? 10
  });

  router.post("/login", loginLimiter, validateRequest({ body: loginSchema }), controller.login);
  router.get("/me", deps.authenticate, controller.me);
  router.post("/logout", controller.logout);
  router.post(
    "/activate-account",
    tokenLimiter,
    validateRequest({ body: activateAccountSchema }),
    controller.activateAccount
  );
  router.post(
    "/forgot-password",
    forgotLimiter,
    validateRequest({ body: forgotPasswordSchema }),
    controller.forgotPassword
  );
  router.post(
    "/reset-password",
    tokenLimiter,
    validateRequest({ body: resetPasswordSchema }),
    controller.resetPassword
  );
  router.post(
    "/change-password",
    tokenLimiter,
    deps.authenticate,
    validateRequest({ body: changePasswordSchema }),
    controller.changePassword
  );

  return router;
}
