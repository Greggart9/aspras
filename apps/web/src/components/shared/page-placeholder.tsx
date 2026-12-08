import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
export function PagePlaceholder({ title, description }: { title: string; description: string }) {
  return <section className="space-y-6"><PageHeader title={title} description={description} /><Card><p className="text-sm text-muted-foreground">Route scaffold only. Feature implementation is pending.</p></Card></section>;
}
