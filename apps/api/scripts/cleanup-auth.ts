import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { createPrismaAuthRepository } from "../src/modules/auth/auth.repository";

async function main() {
  const prisma = new PrismaClient();
  try {
    const repo = createPrismaAuthRepository(prisma);
    const result = await repo.cleanupExpiredRecords(new Date());
    console.log(
      `ASPRAS auth cleanup complete: removed ${result.sessionsDeleted} expired/revoked sessions and ${result.tokensDeleted} expired/consumed tokens.`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Auth cleanup failed:", error instanceof Error ? error.message : "Unknown error");
  process.exit(1);
});
