import { ArrowRight, Compass } from "lucide-react";
import Link from "next/link";
import { PublicSection } from "@/components/public/public-section";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { buildPublicStaffFilterHref } from "@/config/navigation";
import { routes } from "@/config/routes";
import type { PublicResearchArea } from "@/features/home/types";

export interface ResearchAreasSectionProps {
  researchAreas: PublicResearchArea[];
}

export function ResearchAreasSection({ researchAreas }: ResearchAreasSectionProps) {
  return (
    <PublicSection
      id="research-areas"
      title="Explore research areas"
      description="Discover academic expertise across a diverse range of research disciplines based on manually declared public research interests."
      muted
      action={
        <Button asChild variant="outline" size="sm">
          <Link href={routes.staffDirectory}>
            Explore researchers
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      }
    >
      {researchAreas.length === 0 ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              icon={<Compass aria-hidden="true" className="size-5" />}
              title="Research areas are not yet available for exploration"
              description="Controlled research disciplines will appear here as the university taxonomy is populated."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {researchAreas.map((area) => (
            <Card key={area.id} className="flex h-full flex-col justify-between">
              <CardHeader className="space-y-2 pb-2">
                <CardTitle className="wrap-anywhere text-heading-5">
                  <Link
                    href={buildPublicStaffFilterHref({ researchArea: area.id })}
                    className="underline-offset-4 hover:text-primary hover:underline"
                  >
                    {area.name}
                  </Link>
                </CardTitle>
                {area.description && (
                  <p className="line-clamp-2 text-body-sm text-muted-foreground">
                    {area.description}
                  </p>
                )}
              </CardHeader>
              <CardFooter className="flex items-center justify-between gap-2 border-t border-border pt-3">
                <Badge variant="secondary" className="font-normal">
                  {area.discoverableResearcherCount}{" "}
                  {area.discoverableResearcherCount === 1 ? "researcher" : "researchers"}
                </Badge>
                <Link
                  href={buildPublicStaffFilterHref({ researchArea: area.id })}
                  className="inline-flex items-center gap-1 text-body-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  Explore
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </PublicSection>
  );
}
