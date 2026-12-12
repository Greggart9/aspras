import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { ActivateAccountForm } from "@/features/auth/components/activate-account-form";

export const metadata: Metadata = {
  title: "Activate account | ASPRAS"
};

export default function ActivateAccountPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Activate your account"
        description="Create a secure password to access your academic staff workspace."
      />
      <Suspense fallback={null}>
        <ActivateAccountForm />
      </Suspense>
    </div>
  );
}
