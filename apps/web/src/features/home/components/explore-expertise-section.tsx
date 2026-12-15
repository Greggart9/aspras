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
            Browse all academic staff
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
                <Compass aria-hidden="true" className="size-4 text-primary" />
                <h3 className="text-heading-5 text-foreground">Areas of specialization</h3>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {expertiseAreas.map((area) => (
                  <Link
                    key={area.name}
                    href={buildPublicStaffFilterHref({ specialization: area.name })}
                    className="group block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <Card className="flex h-full flex-col justify-between transition-colors group-hover:border-primary/40">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-body-md font-semibold text-foreground group-hover:text-primary">
                          {area.name}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="flex items-center justify-between pt-0 text-caption text-muted-foreground">
                        <span>
                          {area.discoverableStaffCount} academic{" "}
                          {area.discoverableStaffCount === 1 ? "staff member" : "staff members"}
                        </span>
                        <ArrowRight
                          aria-hidden="true"
                          className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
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
              <div className="flex items-center gap-2">
                <FlaskConical aria-hidden="true" className="size-4 text-primary" />
                <h3 className="text-heading-5 text-foreground">Research interests</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {researchAreas.map((area) => (
                  <Link
                    key={area.id}
                    href={buildPublicStaffFilterHref({ researchArea: area.id })}
                    className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface-raised px-3.5 py-2 text-body-sm text-foreground transition-colors hover:border-primary/40 hover:bg-accent"
                  >
                    <span className="font-medium">{area.name}</span>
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
