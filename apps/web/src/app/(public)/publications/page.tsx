import { PageContainer } from "@/components/layout/page-container";
import { PagePlaceholder } from "@/components/shared/page-placeholder";

export default function Page() {
  return (
    <PageContainer className="py-section-spacing">
      <PagePlaceholder title="Publications" description="Browse verified research." />
    </PageContainer>
  );
}
