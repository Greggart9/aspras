import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthenticatedDashboardShell } from "@/components/layout/authenticated-dashboard-shell";
import { portals } from "@/config/roles";
import { staffNavigation } from "@/config/staff-navigation";
import { requireServerRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false }
};

export default async function StaffDashboardLayout({ children }: { children: ReactNode }) {
  const user = await requireServerRole("STAFF");

  return (
    <AuthenticatedDashboardShell
      navigation={staffNavigation}
      portal={portals.staff}
      initialUser={user}
    >
      {children}
    </AuthenticatedDashboardShell>
  );
}
