import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
export function PagePlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <section className="space-y-dashboard-gap">
      <PageHeader title={title} description={description} />
      <Card>
        <p className="text-body-md text-muted-foreground">Route scaffold only. Feature implementation is pending.</p>
      </Card>
    </section>
  );
}
