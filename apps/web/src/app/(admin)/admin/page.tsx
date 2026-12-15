import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/page-container";
import { site } from "@/config/site";
import { AdminDashboard } from "@/features/dashboard/components/admin-dashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Administrator Dashboard | ${site.name}`,
  robots: { index: false, follow: false }
};

export default function AdminDashboardPage() {
  return (
    <PageContainer className="py-6">
      <AdminDashboard />
    </PageContainer>
  );
}
