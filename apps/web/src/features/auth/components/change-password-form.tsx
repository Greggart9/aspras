"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { FormActions } from "@/components/forms/form-actions";
import { PasswordField } from "@/components/forms/password-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { routes } from "@/config/routes";
import { PasswordRequirements } from "@/features/auth/components/password-requirements";
import {
  changePasswordFormSchema,
  type ChangePasswordFormValues
} from "@/features/auth/schemas";
import { ApiError } from "@/services/api-client";
import { changePasswordRequest } from "@/services/auth.service";

export function ChangePasswordForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    watch,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: ""
    }
  });

  const watchedNewPassword = watch("newPassword");

  async function onSubmit(values: ChangePasswordFormValues) {
    setFormError(null);
    try {
      const response = await changePasswordRequest(values);
      reset();
      queryClient.clear();
      toast.success(response.message);
      router.replace(routes.login);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401 && error.code !== "INVALID_CREDENTIALS") {
          queryClient.clear();
          router.replace(routes.login);
          router.refresh();
          return;
        }
        setFormError(error.message);
      } else {
        setFormError("Unable to update your password right now. Please try again.");
      }
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Change password</CardTitle>
        <CardDescription>
          Updating your password signs out all active sessions. You will need to sign in again with
          your new password.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-form-gap">
          {formError && (
            <Alert variant="destructive" role="alert">
              <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <div>
                <AlertTitle>Password update failed</AlertTitle>
                <AlertDescription>{formError}</AlertDescription>
              </div>
            </Alert>
          )}

          <PasswordField
            {...register("currentPassword")}
            label="Current password"
            autoComplete="current-password"
            required
            disabled={isSubmitting}
            error={errors.currentPassword?.message}
          />

          <PasswordField
            {...register("newPassword")}
            label="New password"
            autoComplete="new-password"
            required
            disabled={isSubmitting}
            error={errors.newPassword?.message}
          />

          <PasswordField
            {...register("confirmPassword")}
            label="Confirm new password"
            autoComplete="new-password"
            required
            disabled={isSubmitting}
            error={errors.confirmPassword?.message}
          />

          <PasswordRequirements password={watchedNewPassword} />

          <FormActions submitLabel="Update password" isLoading={isSubmitting} />
        </form>
      </CardContent>
    </Card>
  );
}
