"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/sonner";
import { StaffForm } from "@/features/staff/components/staff-form";
import { useUpdateStaff } from "@/features/staff/hooks/use-staff";
import type { StaffFormOutput } from "@/features/staff/schemas";
import type { StaffDetail, StaffListItem, UpdateStaffPayload } from "@/features/staff/types";

interface StaffEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: StaffListItem | StaffDetail | null;
}

export function StaffEditDialog({ open, onOpenChange, staff }: StaffEditDialogProps) {
  const updateMutation = useUpdateStaff();

  async function handleSubmit(values: StaffFormOutput) {
    if (!staff) return;

    const payload: UpdateStaffPayload = {
      academicTitle: values.academicTitle || null,
      firstName: values.firstName,
      middleName: values.middleName.trim() ? values.middleName.trim() : null,
      lastName: values.lastName,
      staffCode: values.staffCode,
      academicRank: values.academicRank,
      ...(values.departmentId !== staff.department.id ? { departmentId: values.departmentId } : {}),
      ...(staff.eligibility.canEditEmail &&
      values.email.toLowerCase() !== staff.email.toLowerCase()
        ? { email: values.email }
        : {})
    };

    await updateMutation.mutateAsync({ id: staff.id, payload });
    toast.success("Academic staff information updated.");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit academic staff</DialogTitle>
          <DialogDescription>
            Update official institutional information. Self-managed profile fields and research
            records are preserved.
          </DialogDescription>
        </DialogHeader>
        {open && staff && (
          <StaffForm
            key={staff.id}
            mode="edit"
            initialData={staff}
            submitLabel="Save changes"
            onCancel={() => onOpenChange(false)}
            onSubmitValues={handleSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
