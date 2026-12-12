"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/sonner";
import { FacultyForm } from "@/features/departments/components/faculty-form";
import { useCreateFaculty, useUpdateFaculty } from "@/features/departments/hooks/use-faculties";
import type { Faculty, FacultyPayload } from "@/features/departments/types";

interface FacultyFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  faculty?: Faculty | null;
}

export function FacultyFormDialog({ open, onOpenChange, faculty }: FacultyFormDialogProps) {
  const isEditing = Boolean(faculty);
  const createMutation = useCreateFaculty();
  const updateMutation = useUpdateFaculty();

  async function handleSubmit(payload: FacultyPayload) {
    if (faculty) {
      await updateMutation.mutateAsync({ id: faculty.id, payload });
      toast.success("Faculty updated successfully.");
    } else {
      await createMutation.mutateAsync(payload);
      toast.success("Faculty added successfully.");
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit faculty" : "Add faculty"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update this faculty's name, code, or description. Existing department links are preserved."
              : "Create a new active academic faculty for your university."}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <FacultyForm
            key={faculty?.id ?? "new-faculty"}
            initialData={faculty}
            submitLabel={isEditing ? "Save changes" : "Add faculty"}
            onCancel={() => onOpenChange(false)}
            onSubmitPayload={handleSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
