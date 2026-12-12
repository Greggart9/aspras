import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot password | ASPRAS"
};

export default function ForgotPasswordPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Forgot your password?"
        description="Enter your institutional email address to receive password reset instructions."
      />
      <ForgotPasswordForm />
    </div>
  );
}
