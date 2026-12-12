import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthenticatedDashboardShell } from "@/components/layout/authenticated-dashboard-shell";
import { adminNavigation } from "@/config/admin-navigation";
import { portals } from "@/config/roles";
import { requireServerRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false }
};

export default async function AdminDashboardLayout({ children }: { children: ReactNode }) {
  const user = await requireServerRole("ADMIN");

  return (
    <AuthenticatedDashboardShell
      navigation={adminNavigation}
      portal={portals.admin}
      initialUser={user}
    >
      {children}
    </AuthenticatedDashboardShell>
  );
}
