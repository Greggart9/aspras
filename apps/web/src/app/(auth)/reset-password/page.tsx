import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export const metadata: Metadata = {
  title: "Reset password | ASPRAS"
};

export default function ResetPasswordPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Reset your password"
        description="Create a new password for your ASPRAS account."
      />
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
