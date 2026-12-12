import { env } from "../../config/env";
import { DevelopmentEmailProvider } from "./development.provider";
import type { EmailProvider, EmailSendResult } from "./email.types";
import { ResendEmailProvider } from "./resend.provider";
import { renderAccountActivationEmail } from "./templates/account-activation";
import { renderPasswordResetEmail } from "./templates/password-reset";

export interface EmailService {
  sendAccountActivationEmail(params: {
    to: string;
    recipientName?: string;
    activationUrl: string;
    expiresInHours: number;
  }): Promise<EmailSendResult>;
  sendPasswordResetEmail(params: {
    to: string;
    resetUrl: string;
    expiresInMinutes: number;
  }): Promise<EmailSendResult>;
}

export function createEmailProvider(): EmailProvider {
  if (env.EMAIL_PROVIDER === "resend") {
    return new ResendEmailProvider();
  }
  return new DevelopmentEmailProvider();
}

export function createEmailService(provider: EmailProvider = createEmailProvider()): EmailService {
  return {
    async sendAccountActivationEmail({ to, recipientName, activationUrl, expiresInHours }) {
      const rendered = renderAccountActivationEmail({
        recipientName,
        activationUrl,
        expiresInHours
      });
      return provider.send({
        to,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        tag: "account-activation"
      });
    },

    async sendPasswordResetEmail({ to, resetUrl, expiresInMinutes }) {
      const rendered = renderPasswordResetEmail({
        resetUrl,
        expiresInMinutes
      });
      return provider.send({
        to,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        tag: "password-reset"
      });
    }
  };
}

export const emailService = createEmailService();
