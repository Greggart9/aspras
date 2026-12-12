function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface PasswordResetTemplateParams {
  resetUrl: string;
  expiresInMinutes: number;
}

export function renderPasswordResetEmail(params: PasswordResetTemplateParams): {
  subject: string;
  html: string;
  text: string;
} {
  const safeUrl = escapeHtml(params.resetUrl);
  const minutes = params.expiresInMinutes;

  const subject = "Reset your ASPRAS password";

  const text = [
    "Hello,",
    "",
    "We received a request to reset the password associated with your ASPRAS account.",
    "Use the link below to choose a new password:",
    "",
    params.resetUrl,
    "",
    `This password reset link expires in ${minutes} minutes and can only be used once.`,
    "If you did not request a password reset, you can safely ignore this email and your password will remain unchanged.",
    "",
    "ASPRAS"
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; line-height: 1.5; max-width: 560px; margin: 0 auto; padding: 24px;">
    <h1 style="font-size: 20px; margin: 0 0 16px;">Reset your ASPRAS password</h1>
    <p>Hello,</p>
    <p>We received a request to reset the password associated with your ASPRAS account.</p>
    <p style="margin: 24px 0;">
      <a href="${safeUrl}" style="display: inline-block; background-color: #1e40af; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">Reset password</a>
    </p>
    <p style="font-size: 13px; color: #475569;">This link expires in ${minutes} minutes and can only be used once. If the button does not work, copy and paste this address into your browser:<br />${safeUrl}</p>
    <p style="font-size: 13px; color: #475569;">If you did not request a password reset, you can safely ignore this message.</p>
    <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
    <p style="font-size: 12px; color: #64748b; margin: 0;">ASPRAS — Academic Staff Profiling and Research Analytics System</p>
  </body>
</html>`;

  return { subject, html, text };
}
