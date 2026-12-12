import { PageContainer } from "@/components/layout/page-container";
import { PagePlaceholder } from "@/components/shared/page-placeholder";

export default function Page() {
  return (
    <PageContainer className="py-section-spacing">
      <PagePlaceholder
        title="Academic staff directory"
        description="Search and filter public university academic staff profiles by name, faculty, department, and expertise. Full directory implementation is scheduled for Phase 11."
      />
    </PageContainer>
  );
}
