"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/sonner";
import { DepartmentForm } from "@/features/departments/components/department-form";
import {
  useCreateDepartment,
  useUpdateDepartment
} from "@/features/departments/hooks/use-departments";
import type { Department, DepartmentPayload } from "@/features/departments/types";

interface DepartmentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  department?: Department | null;
  onRequestCreateFaculty?: () => void;
}

export function DepartmentFormDialog({
  open,
  onOpenChange,
  department,
  onRequestCreateFaculty
}: DepartmentFormDialogProps) {
  const isEditing = Boolean(department);
  const createMutation = useCreateDepartment();
  const updateMutation = useUpdateDepartment();

  async function handleSubmit(payload: DepartmentPayload) {
    if (department) {
      const updatePayload: Partial<DepartmentPayload> = {
        name: payload.name,
        code: payload.code,
        description: payload.description,
        ...(payload.facultyId !== department.facultyId ? { facultyId: payload.facultyId } : {})
      };
      await updateMutation.mutateAsync({ id: department.id, payload: updatePayload });
      toast.success("Department updated successfully.");
    } else {
      await createMutation.mutateAsync(payload);
      toast.success("Department added successfully.");
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit department" : "Add department"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update this department's details. Archival status is changed via archive or restore actions."
              : "Create an active academic department under an active faculty."}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <DepartmentForm
            key={department?.id ?? "new-department"}
            initialData={department}
            submitLabel={isEditing ? "Save changes" : "Add department"}
            onCancel={() => onOpenChange(false)}
            onRequestCreateFaculty={onRequestCreateFaculty}
            onSubmitPayload={handleSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
