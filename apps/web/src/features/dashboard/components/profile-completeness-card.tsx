"use client";

import { ArrowRight, CheckCircle2, CircleDashed, UserCheck } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { routes } from "@/config/routes";
import type { StaffDashboardSummary } from "@/features/analytics/types";

export interface ProfileCompletenessCardProps {
  profileCompleteness: StaffDashboardSummary["profileCompleteness"];
}

export function ProfileCompletenessCard({ profileCompleteness }: ProfileCompletenessCardProps) {
  const { score, missingSections, sections, note } = profileCompleteness;
  const completedCount = sections.filter((section) => section.completed).length;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-heading-4">
            <UserCheck aria-hidden="true" className="size-4 text-primary" />
            <span>Academic profile completeness</span>
          </CardTitle>
          <CardDescription>{note}</CardDescription>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={score >= 80 ? "success" : "warning"} className="tabular-nums">
            {score}% complete
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-body-sm">
            <span className="text-muted-foreground">
              {completedCount} of {sections.length} profile sections completed
            </span>
            <span className="font-medium tabular-nums">{score}%</span>
          </div>
          <Progress
            value={score}
            max={100}
            aria-label={`Academic profile completeness ${score} percent`}
          />
        </div>

        {missingSections.length > 0 ? (
          <div className="space-y-2">
            <p className="text-body-sm font-medium text-foreground">
              Sections available to enrich your academic profile:
            </p>
            <div className="flex flex-wrap gap-2">
              {missingSections.map((section) => (
                <Badge key={section.key} variant="neutral" className="gap-1.5">
                  <CircleDashed aria-hidden="true" className="size-3 text-muted-foreground" />
                  <span>{section.label}</span>
                  <span className="text-muted-foreground tabular-nums">(+{section.weight}%)</span>
                </Badge>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-body-sm text-success-foreground">
            <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-success" />
            <span>
              All eight core profile sections are complete. Keep your biography, teaching, and
              achievements current as your work evolves.
            </span>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant={missingSections.length > 0 ? "default" : "outline"}>
            <Link href={routes.dashboard.profile}>
              {missingSections.length > 0 ? "Complete academic profile" : "Update academic profile"}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href={routes.dashboard.settings}>Manage visibility &amp; privacy</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
