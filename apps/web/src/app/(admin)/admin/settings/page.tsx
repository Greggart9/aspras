import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";

export const metadata: Metadata = {
  title: "Account settings | ASPRAS"
};

export default function AdminSettingsPage() {
  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title="Account settings"
        description="Manage your administrator account password and security settings."
      />
      <PageContainer width="form" padding="none" className="mx-0">
        <ChangePasswordForm />
      </PageContainer>
    </section>
  );
}
