import { UserStatus } from "@prisma/client";
import { AppError } from "../../utils/api-error";
import { hashOpaqueToken } from "../../utils/crypto";
import { normalizeEmail } from "../../utils/normalization";
import {
  hashPassword,
  validatePasswordPolicy,
  verifyDummyPassword,
  verifyPassword
} from "../../utils/password";
import { toAuthUser, type AuthRepository, type AuthUser } from "./auth.types";
import type { SessionService } from "./session.service";

export interface AuthService {
  login(input: {
    email: string;
    password: string;
    userAgent?: string;
  }): Promise<{
    user: AuthUser;
    sessionToken: string;
    expiresAt: Date;
  }>;
  activateAccount(input: {
    token: string;
    password: string;
  }): Promise<{ message: string }>;
  changePassword(input: {
    userId: string;
    currentPassword: string;
    newPassword: string;
  }): Promise<{ message: string }>;
  logout(rawSessionToken: string | undefined): Promise<{ loggedOut: true }>;
}

const INVALID_CREDENTIALS_MESSAGE = "Invalid email address or password.";

export function createAuthService(
  repo: AuthRepository,
  sessionService: SessionService,
  clock: () => Date = () => new Date()
): AuthService {
  return {
    async login({ email, password, userAgent }) {
      const normalizedEmail = normalizeEmail(email);
      const user = await repo.findUserByEmail(normalizedEmail);

      if (!user || user.status !== UserStatus.ACTIVE || !user.passwordHash) {
        await verifyDummyPassword(password);
        throw new AppError(401, "INVALID_CREDENTIALS", INVALID_CREDENTIALS_MESSAGE);
      }

      const passwordMatches = await verifyPassword(user.passwordHash, password);
      if (!passwordMatches) {
        throw new AppError(401, "INVALID_CREDENTIALS", INVALID_CREDENTIALS_MESSAGE);
      }

      const issued = await sessionService.issueSession(user.id, userAgent);
      await repo.updateLastLogin(user.id, clock());

      return {
        user: toAuthUser(user),
        sessionToken: issued.rawToken,
        expiresAt: issued.expiresAt
      };
    },

    async activateAccount({ token, password }) {
      const policy = validatePasswordPolicy(password);
      if (!policy.valid) {
        throw new AppError(
          400,
          "PASSWORD_POLICY_VIOLATION",
          policy.errors[0] ?? "Password does not meet security requirements."
        );
      }

      const passwordHash = await hashPassword(password);
      const result = await repo.consumeActivationTokenAndActivateUser({
        tokenHash: hashOpaqueToken(token),
        passwordHash,
        now: clock()
      });

      if (!result.ok) {
        throw new AppError(
          400,
          "INVALID_TOKEN",
          "This activation link is invalid, expired, or has already been used."
        );
      }

      return {
        message: "Your account has been activated. You can now sign in to your academic workspace."
      };
    },

    async changePassword({ userId, currentPassword, newPassword }) {
      const user = await repo.findUserById(userId);
      if (!user || user.status !== UserStatus.ACTIVE || !user.passwordHash) {
        throw new AppError(401, "AUTHENTICATION_REQUIRED", "Authentication is required.");
      }

      const currentMatches = await verifyPassword(user.passwordHash, currentPassword);
      if (!currentMatches) {
        throw new AppError(401, "INVALID_CREDENTIALS", "Current password is incorrect.");
      }

      const policy = validatePasswordPolicy(newPassword, { email: user.email });
      if (!policy.valid) {
        throw new AppError(
          400,
          "PASSWORD_POLICY_VIOLATION",
          policy.errors[0] ?? "Password does not meet security requirements."
        );
      }

      const newPasswordHash = await hashPassword(newPassword);
      await repo.updatePasswordAndRevokeSessions({
        userId: user.id,
        passwordHash: newPasswordHash,
        now: clock()
      });

      return {
        message: "Your password has been updated. Please sign in again with your new password."
      };
    },

    async logout(rawSessionToken: string | undefined) {
      await sessionService.revokeSessionByRawToken(rawSessionToken);
      return { loggedOut: true };
    }
  };
}
