import type { Request, Response } from "express";
import { env } from "../../config/env";
import {
  clearCsrfCookie,
  clearSessionCookie,
  setCsrfCookie,
  setSessionCookie
} from "../../config/session";
import { getValidated } from "../../middleware/validate";
import { AppError } from "../../utils/api-error";
import { generateOpaqueToken, parseCookieHeader } from "../../utils/crypto";
import { sendSuccess } from "../../utils/api-response";
import type {
  ActivateAccountInput,
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput
} from "./auth.schema";
import type { AuthService } from "./auth.service";
import type { PasswordResetService } from "./password-reset.service";

export function createAuthController(
  authService: AuthService,
  passwordResetService: PasswordResetService
) {
  return {
    async login(req: Request, res: Response) {
      const { body } = getValidated<LoginInput>(res);
      const userAgent =
        typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : undefined;

      const result = await authService.login({
        email: body!.email,
        password: body!.password,
        userAgent
      });

      const csrfToken = generateOpaqueToken();
      setSessionCookie(res, result.sessionToken, result.expiresAt);
      setCsrfCookie(res, csrfToken, result.expiresAt);
      res.setHeader("Cache-Control", "no-store");

      sendSuccess(res, { user: result.user }, 200);
    },

    async me(req: Request, res: Response) {
      if (!req.auth) {
        throw new AppError(401, "AUTHENTICATION_REQUIRED", "Authentication is required.");
      }

      const cookies = parseCookieHeader(req.headers.cookie);
      if (!cookies[env.CSRF_COOKIE_NAME]) {
        setCsrfCookie(res, generateOpaqueToken());
      }

      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.setHeader("Pragma", "no-cache");
      sendSuccess(res, { user: req.auth.user }, 200);
    },

    async logout(req: Request, res: Response) {
      const cookies = parseCookieHeader(req.headers.cookie);
      const rawSessionToken = cookies[env.SESSION_COOKIE_NAME];

      await authService.logout(rawSessionToken);
      clearSessionCookie(res);
      clearCsrfCookie(res);
      res.setHeader("Cache-Control", "no-store");

      sendSuccess(res, { loggedOut: true }, 200);
    },

    async activateAccount(_req: Request, res: Response) {
      const { body } = getValidated<ActivateAccountInput>(res);
      const result = await authService.activateAccount({
        token: body!.token,
        password: body!.password
      });

      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, result, 200);
    },

    async forgotPassword(_req: Request, res: Response) {
      const { body } = getValidated<ForgotPasswordInput>(res);
      const result = await passwordResetService.requestPasswordReset(body!.email);

      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, result, 200);
    },

    async resetPassword(_req: Request, res: Response) {
      const { body } = getValidated<ResetPasswordInput>(res);
      const result = await passwordResetService.completePasswordReset(
        body!.token,
        body!.password
      );

      res.setHeader("Cache-Control", "no-store");
      sendSuccess(res, result, 200);
    },

    async changePassword(req: Request, res: Response) {
      if (!req.auth) {
        throw new AppError(401, "AUTHENTICATION_REQUIRED", "Authentication is required.");
      }

      const { body } = getValidated<ChangePasswordInput>(res);
      const result = await authService.changePassword({
        userId: req.auth.user.id,
        currentPassword: body!.currentPassword,
        newPassword: body!.newPassword
      });

      clearSessionCookie(res);
      clearCsrfCookie(res);
      res.setHeader("Cache-Control", "no-store");

      sendSuccess(res, result, 200);
    }
  };
}
