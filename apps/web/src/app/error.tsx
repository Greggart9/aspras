"use client";

import Link from "@/components/motion/curtain-link";
import { PageContainer } from "@/components/layout/page-container";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <PageContainer as="main" width="reading" className="grid min-h-dvh place-content-center py-section-spacing">
      <ErrorState
        headingAs="h1" title="Something went wrong"
        description="We couldn’t display this page. Try again or return to the homepage."
        onRetry={reset}
        alternativeAction={<Button asChild variant="outline"><Link href={routes.home}>Return home</Link></Button>}
      />
    </PageContainer>
  );
}
