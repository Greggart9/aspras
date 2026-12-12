"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Briefcase, Pencil, Plus, Trash2 } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormError } from "@/components/forms/form-error";
import { SelectField } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  useCreateExperience,
  useDeleteExperience,
  useUpdateExperience
} from "@/features/profile/hooks/use-profile";
import {
  EXPERIENCE_CATEGORY_OPTIONS,
  experienceFormSchema,
  type ExperienceFormValues
} from "@/features/profile/schemas";
import type { StaffExperienceItem } from "@/features/profile/types";
import { ApiError } from "@/services/api-client";

export interface ExperienceSectionProps {
  experiences: StaffExperienceItem[];
  forceAddSignal?: number;
}

export function ExperienceSection({
  experiences,
  forceAddSignal = 0
}: ExperienceSectionProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StaffExperienceItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<StaffExperienceItem | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const createMutation = useCreateExperience();
  const updateMutation = useUpdateExperience();
  const deleteMutation = useDeleteExperience();
  const isPending = createMutation.isPending || updateMutation.isPending;

  const form = useForm<ExperienceFormValues>({
    resolver: zodResolver(experienceFormSchema),
    defaultValues: {
      role: "",
      institution: "",
      category: "ACADEMIC",
      startYear: "",
      endYear: "",
      isCurrent: false,
      description: ""
    }
  });

  const isCurrent = form.watch("isCurrent");

  useEffect(() => {
    if (forceAddSignal > 0) {
      setEditingItem(null);
      setDialogOpen(true);
    }
  }, [forceAddSignal]);

  useEffect(() => {
    if (dialogOpen) {
      setServerError(null);
      form.reset({
        role: editingItem?.role ?? "",
        institution: editingItem?.institution ?? "",
        category: editingItem?.category ?? "ACADEMIC",
        startYear: editingItem ? String(editingItem.startYear) : "",
        endYear: editingItem?.endYear ? String(editingItem.endYear) : "",
        isCurrent: editingItem?.isCurrent ?? false,
        description: editingItem?.description ?? ""
      });
    }
  }, [dialogOpen, editingItem, form]);

  async function onSubmit(values: ExperienceFormValues) {
    setServerError(null);
    const payload = {
      role: values.role.trim(),
      institution: values.institution.trim(),
      category: values.category,
      startYear: Number(values.startYear.trim()),
      endYear: values.isCurrent || !values.endYear.trim() ? null : Number(values.endYear.trim()),
      isCurrent: values.isCurrent,
      description: values.description.trim() ? values.description.trim() : null
    };

    try {
      if (editingItem) {
        await updateMutation.mutateAsync({ id: editingItem.id, data: payload });
        toast.success("Experience record updated.");
      } else {
        await createMutation.mutateAsync(payload);
        toast.success("Experience record added.");
      }
      setDialogOpen(false);
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Unable to save this experience record. Please try again."
      );
    }
  }

  async function confirmDelete() {
    if (!deletingItem) return;
    await deleteMutation.mutateAsync(deletingItem.id);
    toast.success("Experience record removed.");
    setDeletingItem(null);
  }

  function formatDuration(item: StaffExperienceItem): string {
    if (item.isCurrent) return `${item.startYear} – Present`;
    if (item.endYear) return `${item.startYear} – ${item.endYear}`;
    return String(item.startYear);
  }

  return (
    <>
      <Card id="profile-section-experience">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-heading-sm">Academic &amp; professional experience</CardTitle>
            <CardDescription>
              Academic appointments, visiting fellowships, leadership roles, and relevant industry
              experience.
            </CardDescription>
          </div>
          {experiences.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setEditingItem(null);
                setDialogOpen(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              Add experience
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {experiences.length === 0 ? (
            <EmptyState
              icon={<Briefcase aria-hidden="true" className="size-5" />}
              title="No experience records added yet"
              description="Document your academic appointments, teaching history, and relevant professional roles."
              primaryAction={
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setEditingItem(null);
                    setDialogOpen(true);
                  }}
                >
                  Add experience
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-border" aria-label="Academic and professional experience">
              {experiences.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-body-sm font-semibold text-foreground">{item.role}</h3>
                      <Badge variant="outline" className="font-normal">
                        {item.category === "ACADEMIC" ? "Academic" : "Professional"}
                      </Badge>
                    </div>
                    <p className="text-body-sm text-muted-foreground">
                      {item.institution} · {formatDuration(item)}
                    </p>
                    {item.description && (
                      <p className="whitespace-pre-line wrap-anywhere text-body-sm text-foreground/90">
                        {item.description}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Edit ${item.role} at ${item.institution}`}
                      onClick={() => {
                        setEditingItem(item);
                        setDialogOpen(true);
                      }}
                    >
                      <Pencil aria-hidden="true" className="size-4" />
                      <span className="sr-only sm:not-sr-only">Edit</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${item.role} at ${item.institution}`}
                      onClick={() => setDeletingItem(item)}
                    >
                      <Trash2 aria-hidden="true" className="size-4 text-destructive" />
                      <span className="sr-only sm:not-sr-only">Remove</span>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!isPending) setDialogOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingItem ? "Edit experience" : "Add experience"}</DialogTitle>
            <DialogDescription>
              Add an academic appointment or relevant professional role to your profile timeline.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <TextField
              label="Role or position"
              required
              placeholder="e.g., Senior Lecturer, Visiting Fellow, Principal Systems Architect"
              error={form.formState.errors.role?.message}
              disabled={isPending}
              {...form.register("role")}
            />

            <TextField
              label="Institution or organization"
              required
              placeholder="e.g., Department of Computer Science, University of Example"
              error={form.formState.errors.institution?.message}
              disabled={isPending}
              {...form.register("institution")}
            />

            <Controller
              control={form.control}
              name="category"
              render={({ field }) => (
                <SelectField
                  label="Experience type"
                  required
                  value={field.value}
                  onValueChange={field.onChange}
                  options={EXPERIENCE_CATEGORY_OPTIONS.map((opt) => ({
                    value: opt.value,
                    label: opt.label
                  }))}
                  error={form.formState.errors.category?.message}
                  disabled={isPending}
                />
              )}
            />

            <div className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2.5">
              <div className="space-y-0.5">
                <Label htmlFor="experience-is-current" className="text-body-sm font-medium">
                  Current position
                </Label>
                <p className="text-caption text-muted-foreground">
                  Toggle on if you currently hold this appointment or role.
                </p>
              </div>
              <Controller
                control={form.control}
                name="isCurrent"
                render={({ field }) => (
                  <Switch
                    id="experience-is-current"
                    checked={field.value}
                    disabled={isPending}
                    onCheckedChange={(checked) => {
                      field.onChange(checked);
                      if (checked) {
                        form.setValue("endYear", "");
                        form.clearErrors("endYear");
                      }
                    }}
                  />
                )}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Start year"
                required
                inputMode="numeric"
                placeholder="e.g., 2019"
                error={form.formState.errors.startYear?.message}
                disabled={isPending}
                {...form.register("startYear")}
              />

              <TextField
                label="End year"
                inputMode="numeric"
                placeholder={isCurrent ? "Present" : "e.g., 2024"}
                error={form.formState.errors.endYear?.message}
                disabled={isPending || isCurrent}
                {...form.register("endYear")}
              />
            </div>

            <TextareaField
              label="Responsibilities & highlights"
              placeholder="Optional summary of academic duties, committees, or leadership scope"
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
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={isPending}>
                {editingItem ? "Save changes" : "Add experience"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={Boolean(deletingItem)}
        onOpenChange={(open) => {
          if (!open) setDeletingItem(null);
        }}
        title="Remove experience record?"
        description="This experience entry will be removed from your academic profile."
        confirmLabel="Remove experience"
        variant="destructive"
        onConfirm={confirmDelete}
      />
    </>
  );
}
