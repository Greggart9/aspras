export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  tag: "account-activation" | "password-reset";
}

export interface EmailSendResult {
  provider: "development" | "resend";
  accepted: boolean;
  messageId?: string;
  capturePath?: string;
}

export interface EmailProvider {
  readonly name: "development" | "resend";
  send(message: EmailMessage): Promise<EmailSendResult>;
}
