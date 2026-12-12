"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Award, Pencil, Plus, Trash2 } from "lucide-react";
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
import {
  useCreateAchievement,
  useDeleteAchievement,
  useUpdateAchievement
} from "@/features/profile/hooks/use-profile";
import {
  ACHIEVEMENT_CATEGORY_OPTIONS,
  achievementFormSchema,
  type AchievementFormValues
} from "@/features/profile/schemas";
import type { AchievementCategory, StaffAchievementItem } from "@/features/profile/types";
import { ApiError } from "@/services/api-client";

const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  AWARD: "Award",
  RECOGNITION: "Recognition",
  CERTIFICATION: "Certification",
  MEMBERSHIP: "Membership",
  HONOR: "Honor",
  OTHER: "Other"
};

export interface AchievementsSectionProps {
  achievements: StaffAchievementItem[];
}

export function AchievementsSection({ achievements }: AchievementsSectionProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StaffAchievementItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<StaffAchievementItem | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const createMutation = useCreateAchievement();
  const updateMutation = useUpdateAchievement();
  const deleteMutation = useDeleteAchievement();
  const isPending = createMutation.isPending || updateMutation.isPending;

  const form = useForm<AchievementFormValues>({
    resolver: zodResolver(achievementFormSchema),
    defaultValues: {
      title: "",
      issuer: "",
      category: "AWARD",
      year: "",
      description: ""
    }
  });

  useEffect(() => {
    if (dialogOpen) {
      setServerError(null);
      form.reset({
        title: editingItem?.title ?? "",
        issuer: editingItem?.issuer ?? "",
        category: editingItem?.category ?? "AWARD",
        year: editingItem?.year ? String(editingItem.year) : "",
        description: editingItem?.description ?? ""
      });
    }
  }, [dialogOpen, editingItem, form]);

  async function onSubmit(values: AchievementFormValues) {
    setServerError(null);
    const payload = {
      title: values.title.trim(),
      issuer: values.issuer.trim(),
      category: values.category,
      year: values.year.trim() ? Number(values.year.trim()) : null,
      description: values.description.trim() ? values.description.trim() : null
    };

    try {
      if (editingItem) {
        await updateMutation.mutateAsync({ id: editingItem.id, data: payload });
        toast.success("Achievement updated.");
      } else {
        await createMutation.mutateAsync(payload);
        toast.success("Achievement added.");
      }
      setDialogOpen(false);
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Unable to save this achievement. Please try again."
      );
    }
  }

  async function confirmDelete() {
    if (!deletingItem) return;
    await deleteMutation.mutateAsync(deletingItem.id);
    toast.success("Achievement removed.");
    setDeletingItem(null);
  }

  return (
    <>
      <Card id="profile-section-achievements">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-heading-sm">
              Professional achievements &amp; memberships
            </CardTitle>
            <CardDescription>
              Optional awards, fellowships, certifications, and professional body memberships.
            </CardDescription>
          </div>
          {achievements.length > 0 && (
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
              Add achievement
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {achievements.length === 0 ? (
            <EmptyState
              icon={<Award aria-hidden="true" className="size-5" />}
              title="No achievements listed yet"
              description="Optionally highlight academic awards, professional certifications, honors, or society memberships."
              primaryAction={
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setEditingItem(null);
                    setDialogOpen(true);
                  }}
                >
                  Add achievement
                </Button>
              }
            />
          ) : (
            <ul
              className="divide-y divide-border"
              aria-label="Professional achievements and memberships"
            >
              {achievements.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-body-sm font-semibold text-foreground">{item.title}</h3>
                      <Badge variant="outline" className="font-normal">
                        {CATEGORY_LABELS[item.category]}
                      </Badge>
                    </div>
                    <p className="text-body-sm text-muted-foreground">
                      {item.issuer}
                      {item.year ? ` · ${item.year}` : ""}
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
                      aria-label={`Edit ${item.title}`}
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
                      aria-label={`Remove ${item.title}`}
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
            <DialogTitle>{editingItem ? "Edit achievement" : "Add achievement"}</DialogTitle>
            <DialogDescription>
              Add an academic award, recognition, certification, or professional membership.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <TextField
              label="Achievement or membership title"
              required
              placeholder="e.g., Distinguished Teaching Award, Fellow of IEEE"
              error={form.formState.errors.title?.message}
              disabled={isPending}
              {...form.register("title")}
            />

            <TextField
              label="Issuing body or organization"
              required
              placeholder="e.g., University Senate, Nigerian Society of Engineers"
              error={form.formState.errors.issuer?.message}
              disabled={isPending}
              {...form.register("issuer")}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={form.control}
                name="category"
                render={({ field }) => (
                  <SelectField
                    label="Category"
                    required
                    value={field.value}
                    onValueChange={field.onChange}
                    options={ACHIEVEMENT_CATEGORY_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: opt.label
                    }))}
                    error={form.formState.errors.category?.message}
                    disabled={isPending}
                  />
                )}
              />

              <TextField
                label="Year"
                inputMode="numeric"
                placeholder="Optional, e.g., 2023"
                error={form.formState.errors.year?.message}
                disabled={isPending}
                {...form.register("year")}
              />
            </div>

            <TextareaField
              label="Description"
              placeholder="Optional context or citation details"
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
                {editingItem ? "Save changes" : "Add achievement"}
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
        title="Remove achievement?"
        description="This entry will be removed from your academic profile."
        confirmLabel="Remove achievement"
        variant="destructive"
        onConfirm={confirmDelete}
      />
    </>
  );
}
