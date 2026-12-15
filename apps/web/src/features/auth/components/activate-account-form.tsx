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
import { activateAccountRequest } from "@/services/auth.service";

export function ActivateAccountForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const [activated, setActivated] = useState(false);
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
    try {
      await activateAccountRequest({
        token,
        password: values.password,
        confirmPassword: values.confirmPassword
      });
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", window.location.pathname);
      }
      setActivated(true);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === "INVALID_TOKEN") {
          setFormError(
            "This activation link is invalid, expired, or has already been used. Contact your university administrator for a new invitation."
          );
        } else if (error.status === 429) {
          setFormError("Too many activation attempts. Please wait a few minutes before trying again.");
        } else {
          setFormError(error.message);
        }
      } else {
        setFormError("Unable to activate your account right now. Please try again.");
      }
    }
  }

  if (activated) {
    return (
      <div className="space-y-form-gap">
        <Alert variant="success" role="status">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <AlertTitle>Account activated</AlertTitle>
            <AlertDescription>
              Your account has been activated. You can now sign in to your academic workspace.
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
            <AlertTitle>Activation link missing</AlertTitle>
            <AlertDescription>
              Use the activation link sent in your invitation email. If you do not have an invitation,
              contact your university administrator.
            </AlertDescription>
          </div>
        </Alert>
        <Button asChild variant="outline" className="w-full">
          <Link href={routes.login}>Go to sign in</Link>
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
            <AlertTitle>Activation failed</AlertTitle>
            <AlertDescription>{formError}</AlertDescription>
          </div>
        </Alert>
      )}

      <PasswordField
        {...register("password")}
        label="Password"
        autoComplete="new-password"
        required
        disabled={isSubmitting}
        error={errors.password?.message}
      />

      <PasswordField
        {...register("confirmPassword")}
        label="Confirm password"
        autoComplete="new-password"
        required
        disabled={isSubmitting}
        error={errors.confirmPassword?.message}
      />

      <PasswordRequirements password={watchedPassword} />

      <Button type="submit" className="w-full" isLoading={isSubmitting}>
        Activate account
      </Button>

      <div className="text-center">
        <Link href={routes.login} className="text-body-sm">
          Already activated? Sign in
        </Link>
      </div>
    </form>
  );
}
