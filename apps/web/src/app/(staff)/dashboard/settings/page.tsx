import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { ProfileVisibilitySettings } from "@/features/profile/components/profile-visibility-settings";

export const metadata: Metadata = {
  title: "Account settings | ASPRAS"
};

export default function StaffSettingsPage() {
  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title="Account settings"
        description="Manage your public profile visibility, contact privacy, and account security."
      />
      <PageContainer width="form" padding="none" className="mx-0 space-y-dashboard-gap">
        <ProfileVisibilitySettings />
        <ChangePasswordForm />
      </PageContainer>
    </section>
  );
}
