import { AccountTokenPurpose, UserStatus, type PrismaClient } from "@prisma/client";
import type {
  AtomicActivationResult,
  AtomicPasswordResetResult,
  AuthRepository,
  AuthUserRecord,
  SessionWithUserRecord
} from "./auth.types";

const authUserSelect = {
  id: true,
  email: true,
  passwordHash: true,
  role: true,
  status: true,
  staff: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      academicTitle: true,
      photoUrl: true
    }
  }
} as const;

export function createPrismaAuthRepository(prisma: PrismaClient): AuthRepository {
  return {
    async findUserByEmail(normalizedEmail: string): Promise<AuthUserRecord | null> {
      return prisma.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: "insensitive" } },
        select: authUserSelect
      });
    },

    async findUserById(userId: string): Promise<AuthUserRecord | null> {
      return prisma.user.findUnique({
        where: { id: userId },
        select: authUserSelect
      });
    },

    async updateLastLogin(userId: string, at: Date): Promise<void> {
      await prisma.user.update({
        where: { id: userId },
        data: { lastLoginAt: at }
      });
    },

    async createSession({ userId, tokenHash, userAgent, expiresAt, now }) {
      const created = await prisma.session.create({
        data: {
          userId,
          tokenHash,
          userAgent,
          expiresAt,
          lastActivityAt: now
        },
        select: { id: true, expiresAt: true }
      });
      return created;
    },

    async findSessionWithUserByTokenHash(tokenHash: string): Promise<SessionWithUserRecord | null> {
      return prisma.session.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          userId: true,
          tokenHash: true,
          expiresAt: true,
          lastActivityAt: true,
          revokedAt: true,
          user: { select: authUserSelect }
        }
      });
    },

    async touchSessionActivity(sessionId: string, at: Date): Promise<void> {
      await prisma.session.update({
        where: { id: sessionId },
        data: { lastActivityAt: at }
      });
    },

    async revokeSessionById(sessionId: string, at: Date): Promise<void> {
      await prisma.session.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: at }
      });
    },

    async revokeSessionByTokenHash(tokenHash: string, at: Date): Promise<void> {
      await prisma.session.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: at }
      });
    },

    async revokeAllUserSessions(userId: string, at: Date): Promise<number> {
      const result = await prisma.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: at }
      });
      return result.count;
    },

    async replaceAccountToken({ userId, purpose, tokenHash, expiresAt, now }) {
      return prisma.$transaction(async (tx) => {
        await tx.accountToken.updateMany({
          where: { userId, purpose, consumedAt: null },
          data: { consumedAt: now }
        });

        return tx.accountToken.create({
          data: {
            userId,
            purpose,
            tokenHash,
            expiresAt
          },
          select: { id: true, expiresAt: true }
        });
      });
    },

    async consumeActivationTokenAndActivateUser({
      tokenHash,
      passwordHash,
      now
    }): Promise<AtomicActivationResult> {
      return prisma.$transaction(async (tx) => {
        const tokenRecord = await tx.accountToken.findUnique({
          where: { tokenHash },
          select: {
            id: true,
            userId: true,
            purpose: true,
            expiresAt: true,
            consumedAt: true,
            user: { select: { id: true, status: true } }
          }
        });

        if (
          !tokenRecord ||
          tokenRecord.purpose !== AccountTokenPurpose.ACCOUNT_ACTIVATION ||
          tokenRecord.consumedAt !== null ||
          tokenRecord.expiresAt <= now
        ) {
          return { ok: false, reason: "INVALID_TOKEN" };
        }

        if (tokenRecord.user.status !== UserStatus.INVITED) {
          return { ok: false, reason: "INELIGIBLE_ACCOUNT" };
        }

        // Atomic single-use claim prevents concurrent submissions from succeeding twice
        const claimed = await tx.accountToken.updateMany({
          where: {
            id: tokenRecord.id,
            purpose: AccountTokenPurpose.ACCOUNT_ACTIVATION,
            consumedAt: null,
            expiresAt: { gt: now }
          },
          data: { consumedAt: now }
        });

        if (claimed.count !== 1) {
          return { ok: false, reason: "INVALID_TOKEN" };
        }

        const updatedUser = await tx.user.updateMany({
          where: { id: tokenRecord.userId, status: UserStatus.INVITED },
          data: {
            passwordHash,
            status: UserStatus.ACTIVE,
            emailVerifiedAt: now
          }
        });

        if (updatedUser.count !== 1) {
          return { ok: false, reason: "INELIGIBLE_ACCOUNT" };
        }

        await tx.accountToken.updateMany({
          where: {
            userId: tokenRecord.userId,
            purpose: AccountTokenPurpose.ACCOUNT_ACTIVATION,
            consumedAt: null
          },
          data: { consumedAt: now }
        });

        return { ok: true, userId: tokenRecord.userId };
      });
    },

    async consumeResetTokenAndUpdatePassword({
      tokenHash,
      passwordHash,
      now
    }): Promise<AtomicPasswordResetResult> {
      return prisma.$transaction(async (tx) => {
        const tokenRecord = await tx.accountToken.findUnique({
          where: { tokenHash },
          select: {
            id: true,
            userId: true,
            purpose: true,
            expiresAt: true,
            consumedAt: true,
            user: { select: { id: true, status: true } }
          }
        });

        if (
          !tokenRecord ||
          tokenRecord.purpose !== AccountTokenPurpose.PASSWORD_RESET ||
          tokenRecord.consumedAt !== null ||
          tokenRecord.expiresAt <= now
        ) {
          return { ok: false, reason: "INVALID_TOKEN" };
        }

        if (tokenRecord.user.status !== UserStatus.ACTIVE) {
          return { ok: false, reason: "INELIGIBLE_ACCOUNT" };
        }

        const claimed = await tx.accountToken.updateMany({
          where: {
            id: tokenRecord.id,
            purpose: AccountTokenPurpose.PASSWORD_RESET,
            consumedAt: null,
            expiresAt: { gt: now }
          },
          data: { consumedAt: now }
        });

        if (claimed.count !== 1) {
          return { ok: false, reason: "INVALID_TOKEN" };
        }

        const updatedUser = await tx.user.updateMany({
          where: { id: tokenRecord.userId, status: UserStatus.ACTIVE },
          data: { passwordHash }
        });

        if (updatedUser.count !== 1) {
          return { ok: false, reason: "INELIGIBLE_ACCOUNT" };
        }

        await tx.accountToken.updateMany({
          where: {
            userId: tokenRecord.userId,
            purpose: AccountTokenPurpose.PASSWORD_RESET,
            consumedAt: null
          },
          data: { consumedAt: now }
        });

        await tx.session.updateMany({
          where: { userId: tokenRecord.userId, revokedAt: null },
          data: { revokedAt: now }
        });

        return { ok: true, userId: tokenRecord.userId };
      });
    },

    async updatePasswordAndRevokeSessions({ userId, passwordHash, now }) {
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: userId },
          data: { passwordHash }
        });

        await tx.session.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: now }
        });

        await tx.accountToken.updateMany({
          where: {
            userId,
            purpose: AccountTokenPurpose.PASSWORD_RESET,
            consumedAt: null
          },
          data: { consumedAt: now }
        });
      });
    },

    async cleanupExpiredRecords(now: Date) {
      const [sessionsResult, tokensResult] = await prisma.$transaction([
        prisma.session.deleteMany({
          where: {
            OR: [{ expiresAt: { lte: now } }, { revokedAt: { not: null } }]
          }
        }),
        prisma.accountToken.deleteMany({
          where: {
            OR: [{ expiresAt: { lte: now } }, { consumedAt: { not: null } }]
          }
        })
      ]);

      return {
        sessionsDeleted: sessionsResult.count,
        tokensDeleted: tokensResult.count
      };
    }
  };
}
