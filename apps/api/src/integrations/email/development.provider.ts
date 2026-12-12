import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../../config/env";
import type { EmailMessage, EmailProvider, EmailSendResult } from "./email.types";

/**
 * Local development/test email adapter.
 * Captures messages to a gitignored local directory with owner-only file permissions (0600)
 * instead of printing authentication links to application logs or emailing external recipients.
 */
export class DevelopmentEmailProvider implements EmailProvider {
  public readonly name = "development" as const;
  private readonly mailDir: string;

  constructor(mailDir?: string) {
    this.mailDir = mailDir ?? env.DEV_MAIL_DIR ?? path.resolve(process.cwd(), ".local-mail");
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    if (env.NODE_ENV === "production") {
      throw new Error("DevelopmentEmailProvider cannot be used in production.");
    }

    await mkdir(this.mailDir, { recursive: true, mode: 0o700 });

    const id = randomUUID();
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fileName = `${timestamp}_${message.tag}_${id.slice(0, 8)}.json`;
    const filePath = path.join(this.mailDir, fileName);

    const payload = {
      id,
      capturedAt: new Date().toISOString(),
      from: env.EMAIL_FROM,
      to: message.to,
      subject: message.subject,
      tag: message.tag,
      text: message.text,
      html: message.html
    };

    await writeFile(filePath, JSON.stringify(payload, null, 2), { encoding: "utf8", mode: 0o600 });

    return {
      provider: "development",
      accepted: true,
      messageId: id,
      capturePath: filePath
    };
  }
}
