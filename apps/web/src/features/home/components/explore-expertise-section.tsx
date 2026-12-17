import { ArrowRight, Compass, FlaskConical } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { PublicSection } from "@/components/public/public-section";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buildPublicStaffFilterHref } from "@/config/navigation";
import { routes } from "@/config/routes";
import type { PublicExpertiseArea, PublicResearchArea } from "@/features/home/types";

export interface ExploreExpertiseSectionProps {
  expertiseAreas: PublicExpertiseArea[];
  researchAreas: PublicResearchArea[];
}

export function ExploreExpertiseSection({
  expertiseAreas,
  researchAreas
}: ExploreExpertiseSectionProps) {
  const hasAny = expertiseAreas.length > 0 || researchAreas.length > 0;

  return (
    <PublicSection
      id="expertise"
      title="Explore academic expertise"
      description="Browse declared areas of specialization alongside institutional research interests to locate faculty with specific subject-matter expertise."
      action={
        <Button asChild variant="outline" size="sm">
          <Link href={routes.staffDirectory}>
            View all staff
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      }
    >
      {!hasAny ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              icon={<Compass aria-hidden="true" className="size-5" />}
              title="No academic expertise areas listed yet"
              description="Declared specializations and research areas will appear here as academic staff complete their profiles."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-8">
          {expertiseAreas.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Compass aria-hidden="true" className="size-4 text-accent-editorial-ink" />
                <h3 className="font-serif text-heading-5 font-medium text-foreground">
                  Areas of specialization
                </h3>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {expertiseAreas.map((area) => (
                  <Link
                    key={area.name}
                    href={buildPublicStaffFilterHref({ specialization: area.name })}
                    className="group block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <Card className="flex h-full flex-col justify-between transition-interactive duration-normal group-hover:-translate-y-0.5 group-hover:border-border-strong/60 group-hover:shadow-sm">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-body-lg font-medium text-foreground transition-colors group-hover:text-accent-editorial-ink">
                          {area.name}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="flex items-center justify-between pt-0 text-caption text-muted-foreground">
                        <span>
                          {area.discoverableStaffCount}{" "}
                          {area.discoverableStaffCount === 1 ? "researcher" : "researchers"}
                        </span>
                        <ArrowRight
                          aria-hidden="true"
                          className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                        />
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {researchAreas.length > 0 && (
            <div id="research-areas" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FlaskConical aria-hidden="true" className="size-4 text-accent-editorial-ink" />
                  <h3 className="font-serif text-heading-5 font-medium text-foreground">
                    Research interests
                  </h3>
                </div>
                <Link
                  href={routes.staffDirectory}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-caption font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  View all
                  <ArrowRight aria-hidden="true" className="size-3" />
                </Link>
              </div>
              <div className="flex flex-wrap gap-2">
                {researchAreas.map((area) => (
                  <Link
                    key={area.id}
                    href={buildPublicStaffFilterHref({ researchArea: area.id })}
                    className="inline-flex max-w-full items-center gap-2 whitespace-nowrap rounded-full border border-border bg-surface-raised px-3.5 py-1.5 text-body-sm text-foreground transition-interactive duration-fast hover:border-border-strong hover:bg-hover-background"
                  >
                    <span className="truncate font-medium">{area.name}</span>
                    <Badge variant="secondary" className="font-normal">
                      {area.discoverableStaffCount}
                    </Badge>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </PublicSection>
  );
}
