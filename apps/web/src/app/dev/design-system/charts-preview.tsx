import { FileText } from "lucide-react";
import { BarChart } from "@/components/charts/bar-chart";
import { DonutChart } from "@/components/charts/donut-chart";
import { LineChart } from "@/components/charts/line-chart";
import { StatCard } from "@/components/charts/stat-card";

const records = [
  { month: "Jan", articles: 3, talks: 2 },
  { month: "Feb", articles: 5, talks: 4 },
  { month: "Mar", articles: 4, talks: 1 },
  { month: "Apr", articles: 8, talks: 3 },
  { month: "May", articles: 6, talks: 5 }
];

const series = [{ dataKey: "articles", label: "Articles" }, { dataKey: "talks", label: "Talks" }] as const;

export function ChartsPreview() {
  return (
    <section id="chart-examples" aria-labelledby="chart-examples-title" className="space-y-4">
      <div className="space-y-1">
        <h2 id="chart-examples-title" className="text-heading-2">Charts and metrics</h2>
        <p className="text-muted-foreground">Fictional counts for testing charts, labels, and accessible data tables.</p>
      </div>
      <StatCard
        label="Example records" value={42} icon={<FileText className="size-5" />}
        trend={{ direction: "up", label: "Up 4", variant: "neutral" }} comparisonPeriod="vs. prior sample"
      />
      <div className="grid gap-dashboard-gap lg:grid-cols-2">
        <BarChart title="Monthly records" data={records} categoryKey="month" categoryLabel="Month" series={series} />
        <LineChart title="Monthly trend" data={records} categoryKey="month" categoryLabel="Month" series={series} />
        <DonutChart title="Record categories" data={[{ label: "Articles", value: 26 }, { label: "Talks", value: 15 }, { label: "Other", value: 1 }]} />
        <DonutChart title="Empty chart example" data={[{ label: "Articles", value: 0 }]} emptyLabel="No records to plot" />
      </div>
    </section>
  );
}
