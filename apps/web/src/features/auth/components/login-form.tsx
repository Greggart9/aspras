"use client";

import { useState } from "react";
import Link from "@/components/motion/curtain-link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { PasswordField } from "@/components/forms/password-field";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { AUTH_ME_QUERY_KEY, getSafeReturnPath } from "@/features/auth/hooks/use-auth";
import { loginFormSchema, type LoginFormValues } from "@/features/auth/schemas";
import { ApiError } from "@/services/api-client";
import { loginRequest } from "@/services/auth.service";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" }
  });

  async function onSubmit(values: LoginFormValues) {
    setFormError(null);
    try {
      const user = await loginRequest(values);
      queryClient.clear();
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, user);
      const destination = getSafeReturnPath(searchParams.get("next"), user.role);
      router.replace(destination);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 429) {
          setFormError("Too many sign-in attempts. Please wait a few minutes and try again.");
        } else if (error.status === 401) {
          setFormError("Invalid email address or password.");
        } else if (error.status === 503 || error.status === 0) {
          setFormError("The authentication service is currently unavailable. Please try again shortly.");
        } else {
          setFormError(error.message);
        }
      } else {
        setFormError("Unable to complete sign-in. Please try again.");
      }
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-form-gap">
      {formError && (
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <AlertTitle>Sign-in failed</AlertTitle>
            <AlertDescription>{formError}</AlertDescription>
          </div>
        </Alert>
      )}

      <TextField
        {...register("email")}
        label="Institutional email address"
        type="email"
        autoComplete="email"
        placeholder="name@university.edu"
        required
        disabled={isSubmitting}
        error={errors.email?.message}
      />

      <div className="space-y-1">
        <PasswordField
          {...register("password")}
          label="Password"
          autoComplete="current-password"
          required
          disabled={isSubmitting}
          error={errors.password?.message}
        />
        <div className="flex justify-end">
          <Link href={routes.forgotPassword} className="text-body-sm">
            Forgot password?
          </Link>
        </div>
      </div>

      <Button type="submit" className="w-full" isLoading={isSubmitting}>
        Sign in
      </Button>
    </form>
  );
}
