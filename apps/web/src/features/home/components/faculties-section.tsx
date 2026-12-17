import { ArrowRight, Building2, Layers, Users } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { PublicSection } from "@/components/public/public-section";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { buildPublicStaffFilterHref } from "@/config/navigation";
import { routes } from "@/config/routes";
import type { PublicFacultyCardData } from "@/features/home/types";

export interface FacultiesSectionProps {
  faculties: PublicFacultyCardData[];
}

export function FacultiesSection({ faculties }: FacultiesSectionProps) {
  return (
    <PublicSection
      id="faculties"
      title="Browse by faculty and department"
      description="Navigate the university's organizational structure to locate academic staff across faculties and active departments."
      muted
      action={
        <Button asChild variant="outline" size="sm">
          <Link href={routes.staffDirectory}>
            Explore directory
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      }
    >
      {faculties.length === 0 ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              icon={<Building2 aria-hidden="true" className="size-5" />}
              title="No active faculties available yet"
              description="Active university faculties and departments will appear here once configured."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {faculties.map((faculty) => {
            const visibleDepts = faculty.departments.slice(0, 3);
            const remainingDepts = Math.max(0, faculty.departments.length - visibleDepts.length);

            return (
              <Card
                key={faculty.id}
                className="group flex h-full min-w-0 flex-col justify-between transition-interactive duration-normal hover:-translate-y-0.5 hover:border-border-strong/50 hover:shadow-sm"
              >
                <CardHeader className="space-y-2 pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="wrap-anywhere text-heading-5">
                      <Link
                        href={buildPublicStaffFilterHref({ facultyId: faculty.id })}
                        className="transition-colors duration-fast hover:text-accent-editorial-ink"
                      >
                        {faculty.name}
                      </Link>
                    </CardTitle>
                    <Badge variant="outline" className="shrink-0 font-mono text-[0.6875rem]">
                      {faculty.code}
                    </Badge>
                  </div>
                  {faculty.description && (
                    <p className="line-clamp-2 text-body-sm text-muted-foreground">
                      {faculty.description}
                    </p>
                  )}
                </CardHeader>

                <CardContent className="flex-1 space-y-3 pt-0">
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-caption text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Layers aria-hidden="true" className="size-3.5" />
                      {faculty.activeDepartmentCount}{" "}
                      {faculty.activeDepartmentCount === 1 ? "department" : "departments"}
                    </span>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Users aria-hidden="true" className="size-3.5" />
                      {faculty.discoverableStaffCount}{" "}
                      {faculty.discoverableStaffCount === 1 ? "researcher" : "researchers"}
                    </span>
                  </div>

                  {visibleDepts.length > 0 && (
                    <div
                      className="flex flex-wrap items-center gap-1.5"
                      aria-label={`Active departments in ${faculty.name}`}
                    >
                      {visibleDepts.map((dept) => (
                        <Link
                          key={dept.id}
                          href={buildPublicStaffFilterHref({
                            facultyId: faculty.id,
                            departmentId: dept.id
                          })}
                          className="max-w-44 truncate whitespace-nowrap rounded-full border border-border bg-surface px-2.5 py-0.5 text-caption text-foreground transition-interactive duration-fast hover:border-border-strong hover:bg-hover-background"
                        >
                          {dept.name}
                        </Link>
                      ))}
                      {remainingDepts > 0 && (
                        <Badge variant="muted" className="font-normal">
                          +{remainingDepts}
                        </Badge>
                      )}
                    </div>
                  )}
                </CardContent>

                <CardFooter className="border-t border-border pt-3">
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="px-0 text-foreground hover:bg-transparent hover:text-accent-editorial-ink"
                  >
                    <Link href={buildPublicStaffFilterHref({ facultyId: faculty.id })} className="group/link">
                      View staff
                      <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-fast group-hover/link:translate-x-0.5" />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </PublicSection>
  );
}
