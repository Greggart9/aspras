"use client";

import { useEffect, useId, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormError } from "@/components/forms/form-error";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  useCreateQualification,
  useUpdateQualification
} from "@/features/profile/hooks/use-profile";
import {
  QUALIFICATION_SUGGESTIONS,
  qualificationFormSchema,
  type QualificationFormValues
} from "@/features/profile/schemas";
import type { QualificationItem } from "@/features/profile/types";
import { ApiError } from "@/services/api-client";

export interface QualificationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  qualification: QualificationItem | null;
}

export function QualificationDialog({
  open,
  onOpenChange,
  qualification
}: QualificationDialogProps) {
  const isEditing = Boolean(qualification);
  const degreeListId = useId();
  const [serverError, setServerError] = useState<string | null>(null);

  const createMutation = useCreateQualification();
  const updateMutation = useUpdateQualification();
  const isPending = createMutation.isPending || updateMutation.isPending;

  const form = useForm<QualificationFormValues>({
    resolver: zodResolver(qualificationFormSchema),
    defaultValues: {
      degree: qualification?.degree ?? "",
      fieldOfStudy: qualification?.fieldOfStudy ?? "",
      institution: qualification?.institution ?? "",
      year: qualification ? String(qualification.year) : "",
      description: qualification?.description ?? ""
    }
  });

  useEffect(() => {
    if (open) {
      setServerError(null);
      form.reset({
        degree: qualification?.degree ?? "",
        fieldOfStudy: qualification?.fieldOfStudy ?? "",
        institution: qualification?.institution ?? "",
        year: qualification ? String(qualification.year) : "",
        description: qualification?.description ?? ""
      });
    }
  }, [open, qualification, form]);

  function handleOpenChange(nextOpen: boolean) {
    if (isPending) return;
    onOpenChange(nextOpen);
  }

  async function onSubmit(values: QualificationFormValues) {
    setServerError(null);
    const payload = {
      degree: values.degree.trim(),
      fieldOfStudy: values.fieldOfStudy.trim(),
      institution: values.institution.trim(),
      year: Number(values.year.trim()),
      description: values.description.trim() ? values.description.trim() : null
    };

    try {
      if (qualification) {
        await updateMutation.mutateAsync({ id: qualification.id, data: payload });
        toast.success("Qualification updated.");
      } else {
        await createMutation.mutateAsync(payload);
        toast.success("Qualification added.");
      }
      onOpenChange(false);
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Unable to save this qualification. Please try again."
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit qualification" : "Add qualification"}</DialogTitle>
          <DialogDescription>
            Qualifications are self-reported academic or professional credentials displayed on your profile.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <TextField
              label="Qualification or degree"
              required
              list={degreeListId}
              placeholder="e.g., PhD, MSc, BEng, Professional Certification"
              error={form.formState.errors.degree?.message}
              disabled={isPending}
              {...form.register("degree")}
            />
            <datalist id={degreeListId}>
              {QUALIFICATION_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <TextField
            label="Field of study"
            required
            placeholder="e.g., Computer Science"
            error={form.formState.errors.fieldOfStudy?.message}
            disabled={isPending}
            {...form.register("fieldOfStudy")}
          />

          <TextField
            label="Awarding institution"
            required
            placeholder="e.g., University of Example"
            error={form.formState.errors.institution?.message}
            disabled={isPending}
            {...form.register("institution")}
          />

          <TextField
            label="Year obtained"
            required
            inputMode="numeric"
            placeholder="e.g., 2021"
            error={form.formState.errors.year?.message}
            disabled={isPending}
            {...form.register("year")}
          />

          <TextareaField
            label="Description"
            placeholder="Optional thesis focus, distinction, or specialization notes"
            rows={3}
            error={form.formState.errors.description?.message}
            disabled={isPending}
            {...form.register("description")}
          />

          {serverError && <FormError>{serverError}</FormError>}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={isPending}>
              {isEditing ? "Save changes" : "Add qualification"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
