"use client";

import { useState } from "react";
import Link from "@/components/motion/curtain-link";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import {
  forgotPasswordFormSchema,
  type ForgotPasswordFormValues
} from "@/features/auth/schemas";
import { ApiError } from "@/services/api-client";
import { forgotPasswordRequest } from "@/services/auth.service";

const GENERIC_CONFIRMATION =
  "If an eligible account exists for this email address, you will receive password reset instructions.";

export function ForgotPasswordForm() {
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordFormSchema),
    defaultValues: { email: "" }
  });

  async function onSubmit(values: ForgotPasswordFormValues) {
    setFormError(null);
    try {
      const response = await forgotPasswordRequest(values);
      setSubmittedMessage(response.message || GENERIC_CONFIRMATION);
    } catch (error) {
      if (error instanceof ApiError && error.status === 429) {
        setFormError("Too many reset requests. Please wait a few minutes before trying again.");
      } else if (error instanceof ApiError && (error.status === 0 || error.status === 503)) {
        setFormError("Unable to process your request right now. Please try again shortly.");
      } else if (error instanceof ApiError) {
        setFormError(error.message);
      } else {
        setFormError("Unable to process your request. Please try again.");
      }
    }
  }

  if (submittedMessage) {
    return (
      <div className="space-y-form-gap">
        <Alert variant="success" role="status">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <AlertTitle>Check your email</AlertTitle>
            <AlertDescription>{submittedMessage}</AlertDescription>
          </div>
        </Alert>
        <Button asChild variant="outline" className="w-full">
          <Link href={routes.login}>Back to sign in</Link>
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
            <AlertTitle>Request failed</AlertTitle>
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

      <Button type="submit" className="w-full" isLoading={isSubmitting}>
        Send reset link
      </Button>

      <div className="text-center">
        <Link href={routes.login} className="text-body-sm">
          Back to sign in
        </Link>
      </div>
    </form>
  );
}
