import { env } from "../../config/env";
import type { EmailMessage, EmailProvider, EmailSendResult } from "./email.types";

export class ResendEmailProvider implements EmailProvider {
  public readonly name = "resend" as const;
  private readonly apiKey: string;
  private readonly fromAddress: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options?: { apiKey?: string; fromAddress?: string; fetchImpl?: typeof fetch }) {
    const apiKey = options?.apiKey ?? env.RESEND_API_KEY;
    if (!apiKey) {
      throw new Error("RESEND_API_KEY is required for ResendEmailProvider.");
    }
    this.apiKey = apiKey;
    this.fromAddress = options?.fromAddress ?? env.EMAIL_FROM;
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const response = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({
        from: this.fromAddress,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text
      }),
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      throw new Error(`Resend API rejected email request with HTTP ${response.status}`);
    }

    const body = (await response.json().catch(() => ({}))) as { id?: string };

    return {
      provider: "resend",
      accepted: true,
      messageId: body.id
    };
  }
}
