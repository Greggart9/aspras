import type { ReactNode } from "react";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { staffNavigation } from "@/config/navigation";
// TODO: enforce server-side authentication and role checks before real data is exposed.
export default function Layout({ children }: { children: ReactNode }) { return <DashboardLayout navigation={staffNavigation} role="Staff">{children}</DashboardLayout>; }
