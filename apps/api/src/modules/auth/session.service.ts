import { UserStatus } from "@prisma/client";
import {
  getSessionIdleTimeoutMs,
  getSessionTtlMs,
  SESSION_ACTIVITY_UPDATE_THRESHOLD_MS
} from "../../config/session";
import {
  generateOpaqueToken,
  hashOpaqueToken,
  OPAQUE_TOKEN_HEX_REGEX
} from "../../utils/crypto";
import { toAuthUser, type AuthPrincipal, type AuthRepository } from "./auth.types";

export interface SessionService {
  issueSession(userId: string, userAgent?: string): Promise<{
    sessionId: string;
    rawToken: string;
    expiresAt: Date;
  }>;
  validateSessionToken(rawToken: string | undefined): Promise<
    | { ok: true; principal: AuthPrincipal; expiresAt: Date }
    | { ok: false; code: "AUTHENTICATION_REQUIRED" | "SESSION_EXPIRED" }
  >;
  revokeSessionByRawToken(rawToken: string | undefined): Promise<void>;
  revokeAllSessionsForUser(userId: string): Promise<number>;
}

function sanitizeUserAgent(userAgent?: string): string | null {
  if (!userAgent) return null;
  const trimmed = userAgent.trim();
  return trimmed ? trimmed.slice(0, 255) : null;
}

export function createSessionService(
  repo: AuthRepository,
  clock: () => Date = () => new Date()
): SessionService {
  return {
    async issueSession(userId: string, userAgent?: string) {
      const now = clock();
      const rawToken = generateOpaqueToken();
      const tokenHash = hashOpaqueToken(rawToken);
      const expiresAt = new Date(now.getTime() + getSessionTtlMs());

      const created = await repo.createSession({
        userId,
        tokenHash,
        userAgent: sanitizeUserAgent(userAgent),
        expiresAt,
        now
      });

      return {
        sessionId: created.id,
        rawToken,
        expiresAt: created.expiresAt
      };
    },

    async validateSessionToken(rawToken: string | undefined) {
      if (!rawToken || !OPAQUE_TOKEN_HEX_REGEX.test(rawToken)) {
        return { ok: false, code: "AUTHENTICATION_REQUIRED" };
      }

      const tokenHash = hashOpaqueToken(rawToken);
      const session = await repo.findSessionWithUserByTokenHash(tokenHash);
      if (!session) {
        return { ok: false, code: "AUTHENTICATION_REQUIRED" };
      }

      const now = clock();

      if (session.revokedAt !== null) {
        return { ok: false, code: "SESSION_EXPIRED" };
      }

      if (session.expiresAt <= now) {
        return { ok: false, code: "SESSION_EXPIRED" };
      }

      const idleMs = now.getTime() - session.lastActivityAt.getTime();
      if (idleMs > getSessionIdleTimeoutMs()) {
        await repo.revokeSessionById(session.id, now);
        return { ok: false, code: "SESSION_EXPIRED" };
      }

      if (session.user.status !== UserStatus.ACTIVE) {
        await repo.revokeSessionById(session.id, now);
        return { ok: false, code: "AUTHENTICATION_REQUIRED" };
      }

      // Throttle activity updates to avoid unnecessary DB writes on every request
      if (idleMs >= SESSION_ACTIVITY_UPDATE_THRESHOLD_MS) {
        await repo.touchSessionActivity(session.id, now);
      }

      return {
        ok: true,
        principal: {
          sessionId: session.id,
          user: toAuthUser(session.user)
        },
        expiresAt: session.expiresAt
      };
    },

    async revokeSessionByRawToken(rawToken: string | undefined) {
      if (!rawToken || !OPAQUE_TOKEN_HEX_REGEX.test(rawToken)) return;
      await repo.revokeSessionByTokenHash(hashOpaqueToken(rawToken), clock());
    },

    async revokeAllSessionsForUser(userId: string) {
      return repo.revokeAllUserSessions(userId, clock());
    }
  };
}
