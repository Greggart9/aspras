import { BookOpen, Building2, Layers, UsersRound } from "lucide-react";
import { StatCard } from "@/components/charts/stat-card";
import { PageContainer } from "@/components/layout/page-container";
import type { PublicStatistics } from "@/features/home/types";

const numberFormatter = new Intl.NumberFormat("en-US");

export interface InstitutionalStatisticsProps {
  statistics: PublicStatistics | null;
  loading?: boolean;
}

export function InstitutionalStatistics({
  statistics,
  loading = false
}: InstitutionalStatisticsProps) {
  return (
    <section aria-labelledby="institutional-statistics-heading" className="border-t border-border bg-background py-section-spacing">
      <PageContainer className="space-y-6">
        <div className="space-y-1">
          <h2 id="institutional-statistics-heading" className="text-heading-2 text-foreground">
            University research overview
          </h2>
          <p className="text-body-md text-muted-foreground">
            Live figures derived from publicly discoverable researcher profiles, verified publications, and active academic units.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            label="Discoverable researchers"
            value={statistics ? numberFormatter.format(statistics.discoverableResearchers) : undefined}
            description="Active staff with public profiles"
            loading={loading}
            icon={<UsersRound className="size-5" />}
          />
          <StatCard
            label="Verified publications"
            value={statistics ? numberFormatter.format(statistics.verifiedPublications) : undefined}
            description="Unique verified scholarly records"
            loading={loading}
            icon={<BookOpen className="size-5" />}
          />
          <StatCard
            label="Active faculties"
            value={statistics ? numberFormatter.format(statistics.activeFaculties) : undefined}
            description="Current academic faculties"
            loading={loading}
            icon={<Building2 className="size-5" />}
          />
          <StatCard
            label="Active departments"
            value={statistics ? numberFormatter.format(statistics.activeDepartments) : undefined}
            description="Departments under active faculties"
            loading={loading}
            icon={<Layers className="size-5" />}
          />
        </div>
      </PageContainer>
    </section>
  );
}
