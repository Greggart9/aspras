import { ArrowRight, Building2 } from "lucide-react";
import Link from "next/link";
import { PublicSection } from "@/components/public/public-section";
import { EmptyState } from "@/components/shared/empty-state";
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
      title="Explore faculties"
      description="Discover academic research and expertise across the university's active faculties."
      action={
        <Button asChild variant="outline" size="sm">
          <Link href={routes.staffDirectory}>
            Browse directory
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
              title="No active faculties available"
              description="University faculties will appear here once configured by administrators."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {faculties.map((faculty) => (
            <Card key={faculty.id} className="flex h-full flex-col justify-between">
              <CardHeader className="space-y-2 pb-3">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="wrap-anywhere text-heading-5">
                    <Link
                      href={buildPublicStaffFilterHref({ facultyId: faculty.id })}
                      className="underline-offset-4 hover:text-primary hover:underline"
                    >
                      {faculty.name}
                    </Link>
                  </CardTitle>
                  <span className="shrink-0 text-caption font-medium text-muted-foreground">
                    {faculty.code}
                  </span>
                </div>
                {faculty.description && (
                  <p className="line-clamp-3 text-body-sm text-muted-foreground">
                    {faculty.description}
                  </p>
                )}
              </CardHeader>
              <CardContent className="pt-0">
                <dl className="grid grid-cols-2 gap-3 text-body-sm">
                  <div>
                    <dt className="text-caption text-muted-foreground">Departments</dt>
                    <dd className="font-semibold tabular-nums text-foreground">
                      {faculty.activeDepartmentCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted-foreground">Researchers</dt>
                    <dd className="font-semibold tabular-nums text-foreground">
                      {faculty.discoverableResearcherCount}
                    </dd>
                  </div>
                </dl>
              </CardContent>
              <CardFooter className="border-t border-border pt-3">
                <Button asChild variant="ghost" size="sm" className="px-0 text-primary hover:bg-transparent">
                  <Link href={buildPublicStaffFilterHref({ facultyId: faculty.id })}>
                    Explore researchers
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </PublicSection>
  );
}
