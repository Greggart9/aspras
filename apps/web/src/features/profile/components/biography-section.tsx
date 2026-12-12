"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { FileText, Pencil } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormActions } from "@/components/forms/form-actions";
import { FormError } from "@/components/forms/form-error";
import { TextareaField } from "@/components/forms/textarea-field";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useUpdateProfile } from "@/features/profile/hooks/use-profile";
import {
  BIOGRAPHY_COMPLETENESS_MIN_LENGTH,
  BIOGRAPHY_MAX_LENGTH,
  biographyFormSchema,
  type BiographyFormValues
} from "@/features/profile/schemas";
import { ApiError } from "@/services/api-client";

export interface BiographySectionProps {
  biography: string | null;
  forceEditSignal?: number;
}

export function BiographySection({ biography, forceEditSignal = 0 }: BiographySectionProps) {
  const [editing, setEditing] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const updateMutation = useUpdateProfile();

  const form = useForm<BiographyFormValues>({
    resolver: zodResolver(biographyFormSchema),
    defaultValues: { biography: biography ?? "" }
  });

  useEffect(() => {
    if (forceEditSignal > 0) {
      form.reset({ biography: biography ?? "" });
      setServerError(null);
      setEditing(true);
    }
  }, [forceEditSignal, biography, form]);

  const currentValue = form.watch("biography") ?? "";
  const trimmedLength = currentValue.trim().length;

  function openEditor() {
    form.reset({ biography: biography ?? "" });
    setServerError(null);
    setEditing(true);
  }

  function closeEditor() {
    if (updateMutation.isPending) return;
    setServerError(null);
    setEditing(false);
  }

  async function onSubmit(values: BiographyFormValues) {
    setServerError(null);
    try {
      const normalized = values.biography.trim();
      await updateMutation.mutateAsync({
        biography: normalized.length > 0 ? values.biography : null
      });
      toast.success(normalized.length > 0 ? "Biography saved." : "Biography cleared.");
      setEditing(false);
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Unable to save your biography. Please try again."
      );
    }
  }

  return (
    <Card id="profile-section-biography">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="text-heading-sm">Professional biography</CardTitle>
          <CardDescription>
            Summarize your academic background, research focus, teaching interests, and areas of expertise.
          </CardDescription>
        </div>
        {!editing && biography && (
          <Button type="button" variant="outline" size="sm" onClick={openEditor}>
            <Pencil aria-hidden="true" className="size-4" />
            Edit biography
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {editing ? (
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <TextareaField
              label="Biography"
              placeholder="Write a brief professional summary describing your academic background, research focus and areas of expertise."
              rows={6}
              description={`Plain text only. Paragraph breaks are preserved. At least ${BIOGRAPHY_COMPLETENESS_MIN_LENGTH} characters are recommended for profile completeness.`}
              error={form.formState.errors.biography?.message}
              disabled={updateMutation.isPending}
              {...form.register("biography")}
            />
            <div className="flex items-center justify-between text-caption text-muted-foreground">
              <span>
                {trimmedLength < BIOGRAPHY_COMPLETENESS_MIN_LENGTH && trimmedLength > 0
                  ? `${BIOGRAPHY_COMPLETENESS_MIN_LENGTH - trimmedLength} more characters to count toward profile completeness`
                  : "Plain text biography"}
              </span>
              <span
                className={trimmedLength > BIOGRAPHY_MAX_LENGTH ? "font-medium text-destructive" : undefined}
              >
                {trimmedLength} / {BIOGRAPHY_MAX_LENGTH}
              </span>
            </div>
            {serverError && <FormError>{serverError}</FormError>}
            <FormActions
              submitLabel="Save changes"
              cancelLabel="Cancel"
              onCancel={closeEditor}
              isLoading={updateMutation.isPending}
            />
          </form>
        ) : biography ? (
          <div className="space-y-3 text-body-sm leading-relaxed text-foreground">
            {biography.split(/\n{2,}/).map((paragraph, index) => (
              <p key={index} className="whitespace-pre-line wrap-anywhere">
                {paragraph}
              </p>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<FileText aria-hidden="true" className="size-5" />}
            title="Tell others about your academic experience"
            description="Add a professional biography describing your research interests, academic background and areas of expertise."
            primaryAction={
              <Button type="button" size="sm" onClick={openEditor}>
                Add biography
              </Button>
            }
          />
        )}
      </CardContent>
    </Card>
  );
}
