import "dotenv/config";
import readline from "node:readline";
import { PrismaClient, Role, UserStatus } from "@prisma/client";
import { z } from "zod";
import { normalizeEmail } from "../src/utils/normalization";
import { hashPassword, validatePasswordPolicy } from "../src/utils/password";

function promptLine(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error("Password prompt requires an interactive TTY terminal."));
      return;
    }

    const stdin = process.stdin;
    const stdout = process.stdout;
    stdout.write(question);

    let value = "";
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\u0003") {
          // Ctrl+C
          cleanup();
          stdout.write("\n");
          reject(new Error("Administrator creation cancelled."));
          return;
        }
        if (char === "\r" || char === "\n") {
          cleanup();
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (char === "\u007f" || char === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
          }
          continue;
        }
        value += char;
      }
    };

    const cleanup = () => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
    };

    stdin.on("data", onData);
  });
}

async function main() {
  if (process.argv.length > 2) {
    throw new Error(
      "Do not pass credentials as command-line arguments. Run this command interactively without arguments."
    );
  }

  const nodeEnv = process.env.NODE_ENV ?? "development";
  console.log(`ASPRAS administrator bootstrap (NODE_ENV=${nodeEnv})`);

  const rawEmail = await promptLine("Administrator email: ");
  const emailCheck = z.string().trim().email().max(254).safeParse(rawEmail);
  if (!emailCheck.success) {
    throw new Error("Please enter a valid email address.");
  }
  const email = normalizeEmail(emailCheck.data);

  const password = await promptHidden("Password (15-128 characters, hidden): ");
  const confirmPassword = await promptHidden("Confirm password (hidden): ");

  if (password !== confirmPassword) {
    throw new Error("Passwords do not match.");
  }

  const policy = validatePasswordPolicy(password, { email });
  if (!policy.valid) {
    throw new Error(`Password rejected: ${policy.errors.join(" ")}`);
  }

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, role: true, status: true }
    });

    if (existing) {
      if (existing.role === Role.STAFF) {
        throw new Error(
          "An academic staff account already exists for this email. Refusing to promote an existing STAFF account to ADMIN."
        );
      }
      throw new Error(
        "An administrator account already exists for this email. Refusing to overwrite an existing administrator's credentials."
      );
    }

    const passwordHash = await hashPassword(password);
    const now = new Date();

    const created = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: now
      },
      select: { id: true, email: true, role: true, status: true }
    });

    console.log(
      `Created active administrator account: id=${created.id} email=${created.email} role=${created.role} status=${created.status}`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Administrator bootstrap failed:", error instanceof Error ? error.message : "Unknown error");
  process.exit(1);
});
