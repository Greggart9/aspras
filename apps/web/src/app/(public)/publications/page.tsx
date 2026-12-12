import { PageContainer } from "@/components/layout/page-container";
import { PagePlaceholder } from "@/components/shared/page-placeholder";

export default function Page() {
  return (
    <PageContainer className="py-section-spacing">
      <PagePlaceholder
        title="Research publications"
        description="Browse verified university research publications linked to academic staff profiles. Full publication directory implementation is scheduled for Phase 12."
      />
    </PageContainer>
  );
}
