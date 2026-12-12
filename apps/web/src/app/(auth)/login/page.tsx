import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { LoginForm } from "@/features/auth/components/login-form";
import { getDashboardHomeForRole, getServerSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in | ASPRAS"
};

export default async function LoginPage() {
  const existingUser = await getServerSessionUser();
  if (existingUser) {
    redirect(getDashboardHomeForRole(existingUser.role));
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Welcome back"
        description="Sign in to access your university academic staff profiling and research workspace."
      />
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
