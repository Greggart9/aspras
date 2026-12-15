import Link from "@/components/motion/curtain-link";
import { SearchX } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";

export default function NotFound() {
  return (
    <PageContainer as="main" width="reading" className="grid min-h-dvh place-content-center py-section-spacing">
      <EmptyState
        headingAs="h1" title="Page not found"
        description="This address may have changed. Return to the homepage to continue browsing."
        icon={<SearchX aria-hidden="true" className="size-5" />}
        primaryAction={<Button asChild><Link href={routes.home}>Return home</Link></Button>}
      />
    </PageContainer>
  );
}
