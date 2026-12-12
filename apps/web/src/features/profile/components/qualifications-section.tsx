"use client";

import { useEffect, useState } from "react";
import { GraduationCap, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useDeleteQualification } from "@/features/profile/hooks/use-profile";
import type { QualificationItem } from "@/features/profile/types";
import { QualificationDialog } from "./qualification-dialog";

export interface QualificationsSectionProps {
  qualifications: QualificationItem[];
  forceAddSignal?: number;
}

export function QualificationsSection({
  qualifications,
  forceAddSignal = 0
}: QualificationsSectionProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<QualificationItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<QualificationItem | null>(null);
  const deleteMutation = useDeleteQualification();

  useEffect(() => {
    if (forceAddSignal > 0) {
      setEditingItem(null);
      setDialogOpen(true);
    }
  }, [forceAddSignal]);

  function openAdd() {
    setEditingItem(null);
    setDialogOpen(true);
  }

  function openEdit(item: QualificationItem) {
    setEditingItem(item);
    setDialogOpen(true);
  }

  async function confirmDelete() {
    if (!deletingItem) return;
    await deleteMutation.mutateAsync(deletingItem.id);
    toast.success("Qualification removed.");
    setDeletingItem(null);
  }

  return (
    <>
      <Card id="profile-section-qualifications">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-heading-sm">Academic qualifications</CardTitle>
            <CardDescription>
              Self-reported degrees and professional qualifications ordered most recent first.
            </CardDescription>
          </div>
          {qualifications.length > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={openAdd}>
              <Plus aria-hidden="true" className="size-4" />
              Add qualification
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {qualifications.length === 0 ? (
            <EmptyState
              icon={<GraduationCap aria-hidden="true" className="size-5" />}
              title="No qualifications added yet"
              description="Add your academic qualifications to highlight your educational background."
              primaryAction={
                <Button type="button" size="sm" onClick={openAdd}>
                  Add qualification
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-border" aria-label="Academic qualifications">
              {qualifications.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <h3 className="text-body-sm font-semibold text-foreground">
                        {item.degree} in {item.fieldOfStudy}
                      </h3>
                      <span className="text-caption font-medium text-muted-foreground">
                        · {item.year}
                      </span>
                    </div>
                    <p className="text-body-sm text-muted-foreground">{item.institution}</p>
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
                      aria-label={`Edit ${item.degree} in ${item.fieldOfStudy}`}
                      onClick={() => openEdit(item)}
                    >
                      <Pencil aria-hidden="true" className="size-4" />
                      <span className="sr-only sm:not-sr-only">Edit</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${item.degree} in ${item.fieldOfStudy}`}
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

      <QualificationDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        qualification={editingItem}
      />

      <ConfirmationDialog
        open={Boolean(deletingItem)}
        onOpenChange={(open) => {
          if (!open) setDeletingItem(null);
        }}
        title="Remove qualification?"
        description="This qualification will be removed from your academic profile."
        confirmLabel="Remove qualification"
        variant="destructive"
        onConfirm={confirmDelete}
      />
    </>
  );
}
