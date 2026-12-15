"use client";

import { useState } from "react";
import Link from "@/components/motion/curtain-link";
import { useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { PasswordField } from "@/components/forms/password-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { PasswordRequirements } from "@/features/auth/components/password-requirements";
import { setPasswordFormSchema, type SetPasswordFormValues } from "@/features/auth/schemas";
import { ApiError } from "@/services/api-client";
import { resetPasswordRequest } from "@/services/auth.service";

export function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const [completed, setCompleted] = useState(false);
  const [tokenInvalid, setTokenInvalid] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<SetPasswordFormValues>({
    resolver: zodResolver(setPasswordFormSchema),
    defaultValues: { password: "", confirmPassword: "" }
  });

  const watchedPassword = watch("password");

  async function onSubmit(values: SetPasswordFormValues) {
    setFormError(null);
    setTokenInvalid(false);
    try {
      await resetPasswordRequest({
        token,
        password: values.password,
        confirmPassword: values.confirmPassword
      });
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", window.location.pathname);
      }
      setCompleted(true);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === "INVALID_TOKEN") {
          setTokenInvalid(true);
          setFormError("This password reset link is invalid, expired, or has already been used.");
        } else if (error.status === 429) {
          setFormError("Too many attempts. Please wait a few minutes before trying again.");
        } else {
          setFormError(error.message);
        }
      } else {
        setFormError("Unable to reset your password right now. Please try again.");
      }
    }
  }

  if (completed) {
    return (
      <div className="space-y-form-gap">
        <Alert variant="success" role="status">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <AlertTitle>Password updated</AlertTitle>
            <AlertDescription>
              Your password has been reset. You can now sign in with your new password.
            </AlertDescription>
          </div>
        </Alert>
        <Button asChild className="w-full">
          <Link href={routes.login}>Sign in</Link>
        </Button>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="space-y-form-gap">
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <AlertTitle>Reset link missing</AlertTitle>
            <AlertDescription>
              Open the password reset link from your email, or request a new reset link below.
            </AlertDescription>
          </div>
        </Alert>
        <Button asChild variant="outline" className="w-full">
          <Link href={routes.forgotPassword}>Request a new reset link</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-form-gap">
      {formError && (
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <AlertTitle>{tokenInvalid ? "Reset link unavailable" : "Password reset failed"}</AlertTitle>
            <AlertDescription>{formError}</AlertDescription>
          </div>
        </Alert>
      )}

      <PasswordField
        {...register("password")}
        label="New password"
        autoComplete="new-password"
        required
        disabled={isSubmitting}
        error={errors.password?.message}
      />

      <PasswordField
        {...register("confirmPassword")}
        label="Confirm new password"
        autoComplete="new-password"
        required
        disabled={isSubmitting}
        error={errors.confirmPassword?.message}
      />

      <PasswordRequirements password={watchedPassword} />

      <Button type="submit" className="w-full" isLoading={isSubmitting}>
        Reset password
      </Button>

      <div className="flex items-center justify-between text-body-sm">
        <Link href={routes.forgotPassword}>Request new link</Link>
        <Link href={routes.login}>Back to sign in</Link>
      </div>
    </form>
  );
}
