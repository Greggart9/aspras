import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/page-container";
import { site } from "@/config/site";
import { StaffDashboard } from "@/features/dashboard/components/staff-dashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Staff Dashboard | ${site.name}`,
  robots: { index: false, follow: false }
};

export default function StaffDashboardPage() {
  return (
    <PageContainer className="py-6">
      <StaffDashboard />
    </PageContainer>
  );
}
