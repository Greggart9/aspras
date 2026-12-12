import "dotenv/config";
import { PrismaClient, Role, UserStatus } from "@prisma/client";
import { DevelopmentEmailProvider } from "../src/integrations/email/development.provider";
import { createEmailService } from "../src/integrations/email/email.client";
import { createAccountTokenService } from "../src/modules/auth/account-token.service";
import { createPrismaAuthRepository } from "../src/modules/auth/auth.repository";
import { createInvitationService } from "../src/modules/auth/invitation.service";
import { normalizeEmail } from "../src/utils/normalization";

async function main() {
  const nodeEnv = process.env.NODE_ENV ?? "development";
  if (nodeEnv === "production") {
    throw new Error("Refusing to run development staff invitation helper in production.");
  }

  const targetEmail = normalizeEmail(process.argv[2] ?? "a.okafor@example.edu");
  if (!targetEmail.endsWith("@example.edu")) {
    throw new Error(
      "Development invitation helper only operates on fictional @example.edu development accounts."
    );
  }

  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findFirst({
      where: { email: { equals: targetEmail, mode: "insensitive" } },
      select: { id: true, email: true, role: true, status: true }
    });

    if (!user) {
      throw new Error(`No account found for ${targetEmail}. Run "pnpm db:seed" first.`);
    }
    if (user.role !== Role.STAFF || user.status !== UserStatus.INVITED) {
      throw new Error(
        `Account ${user.email} is not an eligible INVITED STAFF account (role=${user.role}, status=${user.status}).`
      );
    }

    const repo = createPrismaAuthRepository(prisma);
    const tokenService = createAccountTokenService(repo);
    const mailService = createEmailService(new DevelopmentEmailProvider());
    const invitationService = createInvitationService(repo, tokenService, mailService);

    const result = await invitationService.createAndSendInvitation(user.id);
    console.log(
      `Generated development activation email for ${user.email} (expires ${result.expiresAt.toISOString()}).`
    );
    if (result.delivery.capturePath) {
      console.log(`Inspect captured email file locally at: ${result.delivery.capturePath}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(
    "Development staff invitation failed:",
    error instanceof Error ? error.message : "Unknown error"
  );
  process.exit(1);
});
