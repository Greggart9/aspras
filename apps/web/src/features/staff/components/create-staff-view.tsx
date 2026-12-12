"use client";

import { useRouter } from "next/navigation";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { toast } from "@/components/ui/sonner";
import { routes } from "@/config/routes";
import { StaffForm } from "@/features/staff/components/staff-form";
import { useCreateStaff } from "@/features/staff/hooks/use-staff";
import type { StaffFormOutput } from "@/features/staff/schemas";

export function CreateStaffView() {
  const router = useRouter();
  const createMutation = useCreateStaff();

  async function handleSubmit(values: StaffFormOutput) {
    const result = await createMutation.mutateAsync({
      academicTitle: values.academicTitle || null,
      firstName: values.firstName,
      middleName: values.middleName.trim() ? values.middleName.trim() : null,
      lastName: values.lastName,
      email: values.email,
      staffCode: values.staffCode,
      departmentId: values.departmentId,
      academicRank: values.academicRank,
      sendInvitation: values.sendInvitation
    });

    if (result.invitation.status === "ACCEPTED") {
      toast.success("Academic staff record created and activation invitation submitted.");
      router.push(`/admin/staff/${result.staff.id}`);
    } else if (result.invitation.status === "FAILED") {
      toast.warning(
        "Academic staff record created, but the activation email could not be sent. You can resend it below."
      );
      router.push(`/admin/staff/${result.staff.id}?invitation=failed`);
    } else {
      toast.success("Academic staff record created without sending an invitation.");
      router.push(`/admin/staff/${result.staff.id}`);
    }
  }

  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title="Add academic staff"
        description="Create an academic staff record and invite the staff member to activate their account."
      />
      <PageContainer width="reading" padding="none" className="mx-0">
        <StaffForm
          mode="create"
          submitLabel="Add academic staff"
          onCancel={() => router.push(routes.admin.staff)}
          onSubmitValues={handleSubmit}
        />
      </PageContainer>
    </section>
  );
}
