import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthLayout } from "@/components/layout/auth-layout";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { PageContainer } from "@/components/layout/page-container";
import { PublicLayout } from "@/components/layout/public-layout";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminNavigation } from "@/config/admin-navigation";
import { portals } from "@/config/roles";
import { routes } from "@/config/routes";
import { staffNavigation } from "@/config/staff-navigation";

export const metadata: Metadata = { title: "Layout showcase | ASPRAS" };

const previewPath = "/dev/layouts";
const previews = [
  { view: "auth", title: "Authentication", description: "Shared branding and form-width content." },
  { view: "staff", title: "Staff dashboard", description: "Expanded sidebar and publication breadcrumbs." },
  { view: "admin", title: "Administrator dashboard", description: "Collapsed sidebar and an example account menu." }
] as const;

export default async function LayoutShowcase({
  searchParams
}: { searchParams: Promise<{ view?: string | string[] }> }) {
  if (process.env.NODE_ENV !== "development") notFound();

  const { view } = await searchParams;
  const back = <Button asChild variant="outline"><Link href={previewPath}>All layout previews</Link></Button>;

  if (view === "auth") {
    return (
      <AuthLayout>
        <PageHeader
          title="Authentication layout"
          description="Resize the viewport to see how the branding panel and form-width content adapt."
          secondaryAction={back}
        />
      </AuthLayout>
    );
  }

  if (view === "staff" || view === "admin") {
    const admin = view === "admin";

    return (
      <DashboardLayout
        navigation={admin ? adminNavigation : staffNavigation}
        portal={portals[view]}
        pathnameOverride={admin ? routes.admin.publicationReview.replace("[id]", "sample") : routes.dashboard.addPublication}
        currentBreadcrumb={admin ? "Sample publication" : undefined}
        defaultCollapsed={admin}
        contentWidth="full"
        user={{
          name: "Marin Vale",
          roleLabel: admin ? "Example administrator" : "Example staff member"
        }}
      >
        <PageHeader
          title={admin ? "Administrator layout" : "Staff layout"}
          description="Try the sidebar toggle, open the navigation drawer at a narrow width, or scroll the example table."
          primaryAction={
            <Button asChild variant="secondary">
              <Link href={previewPath + "?view=" + (admin ? "staff" : "admin")}>
                {admin ? "Switch to staff preview" : "Switch to admin preview"}
              </Link>
            </Button>
          }
          secondaryAction={back}
        />
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <Table className="min-w-4xl" scrollLabel="Wide example table">
            <TableCaption className="sr-only">Layout width examples</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Container</TableHead><TableHead scope="col">Typical content</TableHead>
                <TableHead scope="col">Behavior</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow><TableCell>Full</TableCell><TableCell>Data tables and charts</TableCell><TableCell>Uses the available column width</TableCell></TableRow>
              <TableRow><TableCell>Default</TableCell><TableCell>Dashboard pages</TableCell><TableCell>Uses the content maximum</TableCell></TableRow>
              <TableRow><TableCell>Form or reading</TableCell><TableCell>Forms and publication details</TableCell><TableCell>Applies the relevant width token</TableCell></TableRow>
            </TableBody>
          </Table>
        </div>
        <PageContainer width="reading" padding="none">
          <Card>
            <CardTitle>Reading width</CardTitle>
            <CardDescription>Use a constrained container for a section with long-form text.</CardDescription>
          </Card>
        </PageContainer>
      </DashboardLayout>
    );
  }

  return (
    <PublicLayout>
      <PageContainer className="py-section-spacing" spacing="section">
        <PageHeader
          title="Application layouts"
          description="Try the shared public, authentication and dashboard layouts."
          secondaryAction={<Button asChild variant="outline"><Link href="/dev/design-system">Design system</Link></Button>}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          {previews.map(({ view, title, description }) => (
            <Card key={view} className="space-y-3">
              <CardTitle className="wrap-anywhere">{title}</CardTitle>
              <CardDescription>{description}</CardDescription>
              <Button asChild variant="outline" size="sm">
                <Link href={previewPath + "?view=" + view} aria-label={"Preview " + title.toLowerCase()}>Preview</Link>
              </Button>
            </Card>
          ))}
        </div>
      </PageContainer>
    </PublicLayout>
  );
}
