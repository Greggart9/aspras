import type { Metadata } from "next";
import { ArrowRight, BookOpen, Settings, UserCircle } from "lucide-react";
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { routes } from "@/config/routes";
import { site } from "@/config/site";
import { DashboardCollaboratorPreview } from "@/features/collaborators/components/dashboard-collaborator-preview";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Staff Dashboard | ${site.name}`,
  robots: { index: false, follow: false }
};

export default function StaffDashboardPage() {
  return (
    <PageContainer className="space-y-6 py-6">
      <PageHeader
        title="Academic staff dashboard"
        description="Manage your academic profile, submit and track research publications, and discover potential university collaborators."
      />

      {/* Core Staff Workspace Actions */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-heading-5">
              <UserCircle aria-hidden="true" className="size-4 text-primary" />
              <span>Academic profile</span>
            </CardTitle>
            <CardDescription>
              Update your biography, specializations, qualifications, teaching focus, and research
              interests.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm">
              <Link href={routes.dashboard.profile}>
                Manage profile
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-heading-5">
              <BookOpen aria-hidden="true" className="size-4 text-primary" />
              <span>Research publications</span>
            </CardTitle>
            <CardDescription>
              Draft, submit, and monitor verification status for your scholarly publications.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm">
              <Link href={routes.dashboard.publications}>
                Manage publications
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-heading-5">
              <Settings aria-hidden="true" className="size-4 text-primary" />
              <span>Privacy &amp; account settings</span>
            </CardTitle>
            <CardDescription>
              Control public profile visibility, institutional contact display, and account
              security.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm">
              <Link href={routes.dashboard.settings}>
                Account settings
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Phase 16 Collaborator Recommendations Preview (max 3) */}
      <DashboardCollaboratorPreview />
    </PageContainer>
  );
}
