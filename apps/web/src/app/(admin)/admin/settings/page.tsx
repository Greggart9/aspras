import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { ResearchTaxonomyManager } from "@/features/research/components/research-taxonomy-manager";

export const metadata: Metadata = {
  title: "Administration settings | ASPRAS"
};

export default function AdminSettingsPage() {
  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title="Administration settings"
        description="Manage administrator account security and the controlled university research taxonomy."
      />

      <Tabs defaultValue="security" className="space-y-6">
        <TabsList>
          <TabsTrigger value="security">Account security</TabsTrigger>
          <TabsTrigger value="taxonomy">Research taxonomy</TabsTrigger>
        </TabsList>

        <TabsContent value="security">
          <PageContainer width="form" padding="none" className="mx-0">
            <ChangePasswordForm />
          </PageContainer>
        </TabsContent>

        <TabsContent value="taxonomy">
          <PageContainer width="full" padding="none" className="mx-0">
            <ResearchTaxonomyManager />
          </PageContainer>
        </TabsContent>
      </Tabs>
    </section>
  );
}
