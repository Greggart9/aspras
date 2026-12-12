"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { FormActions } from "@/components/forms/form-actions";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  facultyFormSchema,
  type FacultyFormOutput,
  type FacultyFormValues
} from "@/features/departments/schemas";
import type { Faculty, FacultyPayload } from "@/features/departments/types";
import { ApiError } from "@/services/api-client";

interface FacultyFormProps {
  initialData?: Faculty | null;
  submitLabel: string;
  onCancel: () => void;
  onSubmitPayload: (payload: FacultyPayload) => Promise<void>;
}

export function FacultyForm({
  initialData,
  submitLabel,
  onCancel,
  onSubmitPayload
}: FacultyFormProps) {
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<FacultyFormValues, unknown, FacultyFormOutput>({
    resolver: zodResolver(facultyFormSchema),
    defaultValues: {
      name: initialData?.name ?? "",
      code: initialData?.code ?? "",
      description: initialData?.description ?? ""
    }
  });

  async function onSubmit(values: FacultyFormOutput) {
    setFormError(null);
    try {
      await onSubmitPayload({
        name: values.name,
        code: values.code,
        description: values.description.trim() ? values.description.trim() : null
      });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === "FACULTY_CODE_EXISTS") {
          setError("code", { message: error.message });
          return;
        }
        if (error.code === "FACULTY_NAME_EXISTS") {
          setError("name", { message: error.message });
          return;
        }
        setFormError(error.message);
      } else {
        setFormError("Unable to save faculty. Please try again.");
      }
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-form-gap">
      {formError && (
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <AlertTitle>Could not save faculty</AlertTitle>
            <AlertDescription>{formError}</AlertDescription>
          </div>
        </Alert>
      )}

      <TextField
        {...register("name")}
        label="Faculty name"
        placeholder="Faculty of Computing"
        required
        disabled={isSubmitting}
        error={errors.name?.message}
      />

      <TextField
        {...register("code")}
        label="Faculty code"
        placeholder="FC"
        description="2–20 uppercase letters, numbers, hyphens, or underscores."
        required
        disabled={isSubmitting}
        error={errors.code?.message}
      />

      <TextareaField
        {...register("description")}
        label="Description"
        placeholder="Optional summary of disciplines within this faculty."
        rows={3}
        disabled={isSubmitting}
        error={errors.description?.message}
      />

      <FormActions
        submitLabel={submitLabel}
        onCancel={onCancel}
        isLoading={isSubmitting}
      />
    </form>
  );
}
