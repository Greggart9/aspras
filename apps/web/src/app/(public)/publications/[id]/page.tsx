import { PageContainer } from "@/components/layout/page-container";
import { PagePlaceholder } from "@/components/shared/page-placeholder";

export default function Page() {
  return (
    <PageContainer width="reading" className="py-section-spacing">
      <PagePlaceholder title="Publication details" description="Research metadata and author links." />
    </PageContainer>
  );
}
