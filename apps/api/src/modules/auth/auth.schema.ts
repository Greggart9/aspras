import { z } from "zod";
import { OPAQUE_TOKEN_HEX_REGEX } from "../../utils/crypto";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, validatePasswordPolicy } from "../../utils/password";

const emailField = z
  .string({ error: (issue) => issue.input === undefined ? "Email address is required." : undefined })
  .trim()
  .min(1, "Email address is required.")
  .email("Enter a valid email address.")
  .max(254, "Email address is too long.");

// Passwords are NEVER trimmed or silently truncated.
const loginPasswordField = z
  .string({ error: (issue) => issue.input === undefined ? "Password is required." : undefined })
  .min(1, "Password is required.")
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters long.`);

const newPasswordField = z
  .string({ error: (issue) => issue.input === undefined ? "Password is required." : undefined })
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters long.`)
  .superRefine((value, ctx) => {
    const check = validatePasswordPolicy(value);
    if (!check.valid) {
      for (const message of check.errors) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message });
      }
    }
  });

const opaqueTokenField = z
  .string({ error: (issue) => issue.input === undefined ? "Verification token is required." : undefined })
  .trim()
  .regex(OPAQUE_TOKEN_HEX_REGEX, "This link is invalid or malformed.");

export const loginSchema = z
  .object({
    email: emailField,
    password: loginPasswordField
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: emailField
  })
  .strict();

export const activateAccountSchema = z
  .object({
    token: opaqueTokenField,
    password: newPasswordField,
    confirmPassword: z.string({ error: (issue) => issue.input === undefined ? "Please confirm your password." : undefined })
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"]
  });

export const resetPasswordSchema = z
  .object({
    token: opaqueTokenField,
    password: newPasswordField,
    confirmPassword: z.string({ error: (issue) => issue.input === undefined ? "Please confirm your password." : undefined })
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"]
  });

export const changePasswordSchema = z
  .object({
    currentPassword: loginPasswordField,
    newPassword: newPasswordField,
    confirmPassword: z.string({ error: (issue) => issue.input === undefined ? "Please confirm your new password." : undefined })
  })
  .strict()
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"]
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from your current password.",
    path: ["newPassword"]
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ActivateAccountInput = z.infer<typeof activateAccountSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
