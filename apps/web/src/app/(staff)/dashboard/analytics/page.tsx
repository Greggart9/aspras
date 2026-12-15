import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { site } from "@/config/site";
import { StaffAnalytics } from "@/features/analytics/components/staff-analytics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Research Analytics | ${site.name}`,
  robots: { index: false, follow: false }
};

export default function StaffAnalyticsPage() {
  return (
    <PageContainer className="py-6">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-lg" />}>
        <StaffAnalytics />
      </Suspense>
    </PageContainer>
  );
}
