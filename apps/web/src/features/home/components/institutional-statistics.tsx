import { BookOpen, Building2, Layers, Users } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent } from "@/components/ui/card";
import type { PublicStatistics } from "@/features/home/types";

export interface InstitutionalStatisticsProps {
  statistics: PublicStatistics;
}

const numberFormatter = new Intl.NumberFormat("en-US");

export function InstitutionalStatistics({ statistics }: InstitutionalStatisticsProps) {
  const items = [
    {
      label: "Public academic staff profiles",
      value: statistics.publicAcademicStaff,
      description: "Active staff discoverable in the directory",
      icon: Users
    },
    {
      label: "Active faculties",
      value: statistics.activeFaculties,
      description: "Academic faculties across the university",
      icon: Building2
    },
    {
      label: "Academic departments",
      value: statistics.activeDepartments,
      description: "Active departments within university faculties",
      icon: Layers
    },
    {
      label: "Verified research publications",
      value: statistics.verifiedPublications,
      description: "Administratively verified scholarly contributions",
      icon: BookOpen
    }
  ] as const;

  return (
    <section
      aria-label="Institutional academic overview"
      className="border-t border-border bg-surface py-10"
    >
      <PageContainer>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" role="list">
          {items.map(({ label, value, description, icon: Icon }) => (
            <li key={label} className="min-w-0">
              <Card className="h-full bg-surface-raised">
                <CardContent className="flex items-start justify-between gap-3 p-5">
                  <div className="min-w-0 space-y-1">
                    <p className="text-body-sm font-medium text-muted-foreground">{label}</p>
                    <p className="text-heading-2 font-semibold tabular-nums text-foreground">
                      {numberFormatter.format(value)}
                    </p>
                    <p className="text-caption text-muted-foreground">{description}</p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"
                  >
                    <Icon className="size-5" />
                  </span>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      </PageContainer>
    </section>
  );
}
