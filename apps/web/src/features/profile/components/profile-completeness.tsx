"use client";

import { CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { ProfileCompleteness, ProfileCompletenessKey } from "@/features/profile/types";

export interface ProfileCompletenessCardProps {
  completeness: ProfileCompleteness;
  onSelectSection: (section: ProfileCompletenessKey) => void;
}

export function ProfileCompletenessCard({
  completeness,
  onSelectSection
}: ProfileCompletenessCardProps) {
  const incompleteSections = completeness.sections.filter((section) => !section.completed);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <CardTitle className="text-heading-sm">Complete your academic profile</CardTitle>
          <span className="text-body-sm font-semibold text-foreground" aria-live="polite">
            {completeness.score}% complete
          </span>
        </div>
        <CardDescription>
          Strengthen your academic profile with qualifications, specializations, teaching focus,
          experience, and scholarly links.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Progress
          value={completeness.score}
          max={100}
          aria-label={`Academic profile completeness: ${completeness.score} percent`}
        />

        <ul
          className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
          aria-label="Profile completeness checklist"
        >
          {completeness.sections.map((section) => (
            <li
              key={section.key}
              className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-body-sm"
            >
              <div className="flex min-w-0 items-center gap-2">
                {section.completed ? (
                  <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-success" />
                ) : (
                  <Circle aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                )}
                <span
                  className={
                    section.completed
                      ? "truncate text-muted-foreground"
                      : "truncate font-medium text-foreground"
                  }
                >
                  {section.label}
                </span>
              </div>
              {section.completed ? (
                <span className="shrink-0 text-caption text-muted-foreground">
                  +{section.weight}%
                </span>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-auto shrink-0 px-2 py-0.5 text-caption"
                  onClick={() => onSelectSection(section.key)}
                >
                  Add (+{section.weight}%)
                </Button>
              )}
            </li>
          ))}
        </ul>

        {incompleteSections.length === 0 && (
          <p className="text-body-sm text-muted-foreground">
            All core academic profile sections are filled in. You can update any section at any
            time.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
