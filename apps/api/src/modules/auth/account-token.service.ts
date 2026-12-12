import { AccountTokenPurpose } from "@prisma/client";
import { getActivationTokenTtlMs, getPasswordResetTokenTtlMs } from "../../config/session";
import { generateOpaqueToken, hashOpaqueToken } from "../../utils/crypto";
import type { AuthRepository } from "./auth.types";

export interface AccountTokenService {
  issueToken(
    userId: string,
    purpose: AccountTokenPurpose
  ): Promise<{ id: string; rawToken: string; expiresAt: Date }>;
}

export function createAccountTokenService(
  repo: AuthRepository,
  clock: () => Date = () => new Date()
): AccountTokenService {
  return {
    async issueToken(userId: string, purpose: AccountTokenPurpose) {
      const now = clock();
      const ttlMs =
        purpose === AccountTokenPurpose.ACCOUNT_ACTIVATION
          ? getActivationTokenTtlMs()
          : getPasswordResetTokenTtlMs();
      const rawToken = generateOpaqueToken();
      const tokenHash = hashOpaqueToken(rawToken);
      const expiresAt = new Date(now.getTime() + ttlMs);

      const record = await repo.replaceAccountToken({
        userId,
        purpose,
        tokenHash,
        expiresAt,
        now
      });

      return {
        id: record.id,
        rawToken,
        expiresAt: record.expiresAt
      };
    }
  };
}
