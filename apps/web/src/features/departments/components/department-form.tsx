"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Info } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { FormActions } from "@/components/forms/form-actions";
import { SelectField, type SelectOption } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useFacultyOptions } from "@/features/departments/hooks/use-faculties";
import {
  departmentFormSchema,
  type DepartmentFormOutput,
  type DepartmentFormValues
} from "@/features/departments/schemas";
import type { Department, DepartmentPayload } from "@/features/departments/types";
import { ApiError } from "@/services/api-client";

interface DepartmentFormProps {
  initialData?: Department | null;
  submitLabel: string;
  onCancel: () => void;
  onRequestCreateFaculty?: () => void;
  onSubmitPayload: (payload: DepartmentPayload) => Promise<void>;
}

export function DepartmentForm({
  initialData,
  submitLabel,
  onCancel,
  onRequestCreateFaculty,
  onSubmitPayload
}: DepartmentFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const { data: activeFacultiesData, isLoading: loadingFaculties } = useFacultyOptions("active");

  const activeFaculties = activeFacultiesData?.data ?? [];
  const reassignmentBlocked = Boolean(initialData && initialData.totalStaff > 0);

  const facultyOptions: SelectOption[] = activeFaculties.map((f) => ({
    value: f.id,
    label: `${f.name} (${f.code})`
  }));

  // When editing a department whose current faculty is archived and reassignment is allowed,
  // include the current faculty as a disabled reference option so Select reflects its current value.
  if (
    initialData &&
    !reassignmentBlocked &&
    !facultyOptions.some((opt) => opt.value === initialData.facultyId)
  ) {
    facultyOptions.unshift({
      value: initialData.facultyId,
      label: `${initialData.faculty.name} (${initialData.faculty.code}) — Archived`,
      disabled: true
    });
  }

  const {
    register,
    control,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<DepartmentFormValues, unknown, DepartmentFormOutput>({
    resolver: zodResolver(departmentFormSchema),
    defaultValues: {
      name: initialData?.name ?? "",
      code: initialData?.code ?? "",
      facultyId: initialData?.facultyId ?? "",
      description: initialData?.description ?? ""
    }
  });

  if (!initialData && loadingFaculties) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (!initialData && !loadingFaculties && activeFaculties.length === 0) {
    return (
      <div className="space-y-4">
        <Alert variant="info">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <AlertTitle>Active faculty required</AlertTitle>
            <AlertDescription>
              Create an active faculty before adding a department.
            </AlertDescription>
          </div>
        </Alert>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          {onRequestCreateFaculty && (
            <Button onClick={onRequestCreateFaculty}>Add faculty</Button>
          )}
        </div>
      </div>
    );
  }

  async function onSubmit(values: DepartmentFormOutput) {
    setFormError(null);
    try {
      await onSubmitPayload({
        name: values.name,
        code: values.code,
        facultyId: values.facultyId,
        description: values.description.trim() ? values.description.trim() : null
      });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === "DEPARTMENT_CODE_EXISTS") {
          setError("code", { message: error.message });
          return;
        }
        if (error.code === "DEPARTMENT_NAME_EXISTS") {
          setError("name", { message: error.message });
          return;
        }
        if (error.code === "FACULTY_ARCHIVED" || error.code === "FACULTY_NOT_FOUND") {
          setError("facultyId", { message: error.message });
          return;
        }
        setFormError(error.message);
      } else {
        setFormError("Unable to save department. Please try again.");
      }
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-form-gap">
      {formError && (
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <AlertTitle>Could not save department</AlertTitle>
            <AlertDescription>{formError}</AlertDescription>
          </div>
        </Alert>
      )}

      <TextField
        {...register("name")}
        label="Department name"
        placeholder="Software Engineering"
        required
        disabled={isSubmitting}
        error={errors.name?.message}
      />

      <TextField
        {...register("code")}
        label="Department code"
        placeholder="SWE"
        description="2–20 uppercase letters, numbers, hyphens, or underscores."
        required
        disabled={isSubmitting}
        error={errors.code?.message}
      />

      {reassignmentBlocked && initialData ? (
        <TextField
          label="Faculty"
          value={`${initialData.faculty.name} (${initialData.faculty.code})`}
          readOnly
          disabled
          description="Faculty reassignment is locked while academic staff records are linked to this department."
        />
      ) : (
        <Controller
          control={control}
          name="facultyId"
          render={({ field }) => (
            <SelectField
              label="Faculty"
              placeholder="Select an active faculty"
              emptyMessage="No active faculties available."
              options={facultyOptions}
              value={field.value}
              onValueChange={field.onChange}
              required
              disabled={isSubmitting || loadingFaculties}
              error={errors.facultyId?.message}
            />
          )}
        />
      )}

      <TextareaField
        {...register("description")}
        label="Description"
        placeholder="Optional overview of research and teaching focus."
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
