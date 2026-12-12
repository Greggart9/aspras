"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { PublicationForm } from "./publication-form";

export function CreatePublicationView() {
  const auth = useAuth();

  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title="Add publication"
        description="Provide your research publication details and submit them for verification."
        secondaryAction={
          <Button asChild variant="outline" size="sm">
            <Link href={routes.dashboard.publications}>
              <ArrowLeft aria-hidden="true" className="size-4" />
              Back to publications
            </Link>
          </Button>
        }
      />

      <PageContainer width="reading" padding="none" className="mx-0 max-w-4xl">
        {auth.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-48 w-full rounded-lg" />
            <Skeleton className="h-40 w-full rounded-lg" />
          </div>
        ) : !auth.user || !auth.user.academicStaffId ? (
          <ErrorState
            title="Academic staff profile required"
            description="Your account does not have an associated academic staff profile for publication submission."
          />
        ) : (
          <PublicationForm
            mode="create"
            submitterStaffId={auth.user.academicStaffId}
            submitterDisplayName={auth.user.displayName}
          />
        )}
      </PageContainer>
    </section>
  );
}
