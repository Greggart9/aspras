"use client";

import { BookOpen, FlaskConical, Users } from "lucide-react";
import { BarChart } from "@/components/charts/bar-chart";
import { DonutChart, type DonutDatum } from "@/components/charts/donut-chart";
import { StatCard } from "@/components/charts/stat-card";
import { PUBLICATION_TYPE_LABELS } from "@/features/publications/constants";
import type { PublicStaffResearchSummary } from "@/features/staff/public-types";

export interface ProfileResearchSummaryProps {
  summary: PublicStaffResearchSummary;
}

export function ProfileResearchSummary({ summary }: ProfileResearchSummaryProps) {
  const yearData = summary.publicationsByYear.map((entry) => ({
    year: String(entry.year),
    count: entry.count
  }));

  const typeData: DonutDatum[] = summary.publicationsByType.map((entry) => ({
    label: PUBLICATION_TYPE_LABELS[entry.type] ?? entry.type,
    value: entry.count
  }));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Verified publications"
          value={summary.verifiedPublicationCount}
          description="Unique administratively verified works"
          icon={<BookOpen className="size-5" />}
        />
        <StatCard
          label="Public academic staff co-authors"
          value={summary.publicCoAuthorCount}
          description="Distinct publicly discoverable internal co-authors"
          icon={<Users className="size-5" />}
        />
        <StatCard
          label="Declared research interests"
          value={summary.declaredResearchInterestCount}
          description="Self-declared research taxonomy areas"
          icon={<FlaskConical className="size-5" />}
        />
      </div>

      {summary.verifiedPublicationCount > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {yearData.length > 0 && (
            <BarChart
              title="Verified publications by year"
              description="Unique verified works grouped by original publication year."
              accessibleLabel="Verified publications by publication year"
              data={yearData}
              categoryKey="year"
              categoryLabel="Publication year"
              series={[{ dataKey: "count", label: "Verified publications" }]}
              formatValue={(value) => String(Math.round(value))}
            />
          )}

          {typeData.length > 0 && (
            <DonutChart
              title="Publication types"
              description="Distribution of verified authored and co-authored contributions."
              accessibleLabel="Verified publications by publication type"
              data={typeData}
              formatValue={(value) => String(Math.round(value))}
            />
          )}
        </div>
      )}
    </div>
  );
}
