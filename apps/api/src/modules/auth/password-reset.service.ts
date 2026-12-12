import { AccountTokenPurpose, UserStatus } from "@prisma/client";
import { env } from "../../config/env";
import type { EmailService } from "../../integrations/email/email.client";
import { AppError } from "../../utils/api-error";
import { hashOpaqueToken } from "../../utils/crypto";
import { normalizeEmail } from "../../utils/normalization";
import { hashPassword, validatePasswordPolicy } from "../../utils/password";
import type { AccountTokenService } from "./account-token.service";
import type { AuthRepository } from "./auth.types";

export const FORGOT_PASSWORD_GENERIC_MESSAGE =
  "If an eligible account exists for this email address, password reset instructions will be sent.";

export interface PasswordResetService {
  requestPasswordReset(email: string): Promise<{ message: string }>;
  completePasswordReset(token: string, password: string): Promise<{ message: string }>;
}

export function createPasswordResetService(
  repo: AuthRepository,
  tokenService: AccountTokenService,
  email: EmailService,
  clock: () => Date = () => new Date()
): PasswordResetService {
  return {
    async requestPasswordReset(rawEmail: string) {
      const normalizedEmail = normalizeEmail(rawEmail);
      const user = await repo.findUserByEmail(normalizedEmail);

      // Only ACTIVE accounts are eligible; never reveal existence or status publicly.
      if (user && user.status === UserStatus.ACTIVE) {
        try {
          const issued = await tokenService.issueToken(
            user.id,
            AccountTokenPurpose.PASSWORD_RESET
          );
          const resetUrl = `${env.APP_URL}/reset-password?token=${encodeURIComponent(issued.rawToken)}`;

          await email.sendPasswordResetEmail({
            to: user.email,
            resetUrl,
            expiresInMinutes: env.PASSWORD_RESET_TOKEN_TTL_MINUTES
          });
        } catch (deliveryError) {
          // Record sanitized diagnostic internally without leaking account existence or tokens
          if (env.NODE_ENV !== "test") {
            console.error("Password reset email delivery error:", {
              name: deliveryError instanceof Error ? deliveryError.name : "UnknownError"
            });
          }
        }
      }

      return { message: FORGOT_PASSWORD_GENERIC_MESSAGE };
    },

    async completePasswordReset(rawToken: string, password: string) {
      const policy = validatePasswordPolicy(password);
      if (!policy.valid) {
        throw new AppError(400, "PASSWORD_POLICY_VIOLATION", policy.errors[0] ?? "Password does not meet security requirements.");
      }

      const passwordHash = await hashPassword(password);
      const result = await repo.consumeResetTokenAndUpdatePassword({
        tokenHash: hashOpaqueToken(rawToken),
        passwordHash,
        now: clock()
      });

      if (!result.ok) {
        throw new AppError(
          400,
          "INVALID_TOKEN",
          "This password reset link is invalid, expired, or has already been used."
        );
      }

      return {
        message: "Your password has been reset. You can now sign in with your new password."
      };
    }
  };
}
