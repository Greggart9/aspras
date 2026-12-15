"use client";

import { ArrowRight, BookOpen, PlusCircle } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { routes } from "@/config/routes";
import type { StaffDashboardSummary } from "@/features/analytics/types";
import { PublicationStatusBadge } from "@/features/publications/components/publication-status-badge";
import { PUBLICATION_TYPE_LABELS } from "@/features/publications/constants";

function formatShortDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC"
  });
}

export interface RecentPublicationActivityProps {
  submissions: StaffDashboardSummary["recentSubmissions"];
  workflow: StaffDashboardSummary["submissionWorkflow"];
}

export function RecentPublicationActivity({
  submissions,
  workflow
}: RecentPublicationActivityProps) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-heading-4">
            <BookOpen aria-hidden="true" className="size-4 text-primary" />
            <span>My publication submissions</span>
          </CardTitle>
          <CardDescription>
            Recent publication records you submitted ({workflow.verifiedCount} verified,{" "}
            {workflow.pendingCount} pending review, {workflow.draftCount} draft,{" "}
            {workflow.rejectedCount} requiring revision). Only verified works count toward official
            research output.
          </CardDescription>
        </div>

        <Button asChild variant="outline" size="sm">
          <Link href={routes.dashboard.publications}>
            Manage publications
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent>
        {submissions.length === 0 ? (
          <EmptyState
            icon={<BookOpen aria-hidden="true" className="size-5" />}
            title="No publication submissions yet"
            description="Your academic profile remains active across the university directory. Add a research publication record whenever you are ready to submit one for verification."
            primaryAction={
              <Button asChild size="sm">
                <Link href={routes.dashboard.addPublication}>
                  <PlusCircle aria-hidden="true" className="size-4" />
                  Add publication
                </Link>
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-border" aria-label="Recent publication submissions">
            {submissions.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <p className="wrap-anywhere font-medium text-foreground">{item.title}</p>
                  <p className="text-caption text-muted-foreground">
                    {PUBLICATION_TYPE_LABELS[item.type] ?? item.type}
                    {item.year ? ` · ${item.year}` : ""}
                    {" · Updated "}
                    {formatShortDate(item.updatedAt)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <PublicationStatusBadge status={item.status} />
                  {(item.status === "DRAFT" || item.status === "REJECTED") && (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/dashboard/publications/${item.id}/edit`}>Edit</Link>
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
