function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface AccountActivationTemplateParams {
  recipientName?: string;
  activationUrl: string;
  expiresInHours: number;
}

export function renderAccountActivationEmail(params: AccountActivationTemplateParams): {
  subject: string;
  html: string;
  text: string;
} {
  const greeting = params.recipientName ? `Hello ${params.recipientName},` : "Hello,";
  const safeGreeting = escapeHtml(greeting);
  const safeUrl = escapeHtml(params.activationUrl);
  const hours = params.expiresInHours;

  const subject = "Activate your ASPRAS account";

  const text = [
    greeting,
    "",
    "You have been invited to join your university's academic staff profiling and research analytics platform (ASPRAS).",
    "Activate your account to create your password and access your academic staff workspace:",
    "",
    params.activationUrl,
    "",
    `This activation link expires in ${hours} hours and can only be used once.`,
    "If you were not expecting this invitation, you can safely ignore this email.",
    "",
    "ASPRAS"
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; line-height: 1.5; max-width: 560px; margin: 0 auto; padding: 24px;">
    <h1 style="font-size: 20px; margin: 0 0 16px;">Activate your ASPRAS account</h1>
    <p>${safeGreeting}</p>
    <p>You have been invited to join your university's academic staff profiling and research analytics platform.</p>
    <p>Activate your account to create your password and access your academic staff workspace.</p>
    <p style="margin: 24px 0;">
      <a href="${safeUrl}" style="display: inline-block; background-color: #1e40af; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">Activate account</a>
    </p>
    <p style="font-size: 13px; color: #475569;">This link expires in ${hours} hours and can only be used once. If the button does not work, copy and paste this address into your browser:<br />${safeUrl}</p>
    <p style="font-size: 13px; color: #475569;">If you were not expecting this invitation, you can safely ignore this message.</p>
    <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
    <p style="font-size: 12px; color: #64748b; margin: 0;">ASPRAS — Academic Staff Profiling and Research Analytics System</p>
  </body>
</html>`;

  return { subject, html, text };
}
