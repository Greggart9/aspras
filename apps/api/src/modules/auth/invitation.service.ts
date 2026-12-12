import { AccountTokenPurpose, UserStatus } from "@prisma/client";
import { env } from "../../config/env";
import type { EmailService } from "../../integrations/email/email.client";
import type { EmailSendResult } from "../../integrations/email/email.types";
import { AppError } from "../../utils/api-error";
import type { AccountTokenService } from "./account-token.service";
import { formatDisplayName, type AuthRepository } from "./auth.types";

export interface InvitationService {
  createAndSendInvitation(userId: string): Promise<{
    expiresAt: Date;
    delivery: EmailSendResult;
  }>;
}

/**
 * Reusable account invitation service (consumed by development tooling in Phase 05
 * and by administrator staff creation workflows in Phase 07).
 */
export function createInvitationService(
  repo: AuthRepository,
  tokenService: AccountTokenService,
  email: EmailService
): InvitationService {
  return {
    async createAndSendInvitation(userId: string) {
      const user = await repo.findUserById(userId);
      if (!user) {
        throw new AppError(404, "NOT_FOUND", "Target account could not be found.");
      }
      if (user.status !== UserStatus.INVITED) {
        throw new AppError(
          409,
          "ACCOUNT_NOT_INVITED",
          "Account invitations can only be generated for invited accounts."
        );
      }

      const issued = await tokenService.issueToken(user.id, AccountTokenPurpose.ACCOUNT_ACTIVATION);
      const activationUrl = `${env.APP_URL}/activate-account?token=${encodeURIComponent(issued.rawToken)}`;

      const delivery = await email.sendAccountActivationEmail({
        to: user.email,
        recipientName: formatDisplayName(user),
        activationUrl,
        expiresInHours: env.ACTIVATION_TOKEN_TTL_HOURS
      });

      return {
        expiresAt: issued.expiresAt,
        delivery
      };
    }
  };
}
