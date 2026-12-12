import { PageContainer } from "@/components/layout/page-container";
import { RouteLoading } from "@/components/layout/route-loading";

export default function Loading() {
  return (
    <PageContainer as="main" className="py-section-spacing">
      <RouteLoading />
    </PageContainer>
  );
}
