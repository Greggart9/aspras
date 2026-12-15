"use client";

import {
  AlertTriangle,
  ArrowRight,
  BookCheck,
  ClipboardCheck,
  Cpu,
  UserCheck,
  UserPlus
} from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { routes } from "@/config/routes";
import type { AdminDashboardSummary } from "@/features/analytics/types";

export interface AdministrativeActionItemsProps {
  workflow: AdminDashboardSummary["workflowWorkload"];
  thresholdPercent: number;
}

export function AdministrativeActionItems({
  workflow,
  thresholdPercent
}: AdministrativeActionItemsProps) {
  const items = [
    {
      key: "pending-publications",
      label: "Pending publication reviews",
      description: "Submitted publication records awaiting verification or revision feedback.",
      count: workflow.pendingPublicationSubmissions,
      href: `${routes.admin.publications}?status=PENDING`,
      icon: BookCheck,
      variant: workflow.pendingPublicationSubmissions > 0 ? ("warning" as const) : ("neutral" as const)
    },
    {
      key: "awaiting-classification",
      label: "Classifications awaiting review",
      description: "Verified publications with model-generated research area suggestions to review.",
      count: workflow.classificationRunsAwaitingReview,
      href: routes.admin.publications,
      icon: ClipboardCheck,
      variant:
        workflow.classificationRunsAwaitingReview > 0 ? ("info" as const) : ("neutral" as const)
    },
    {
      key: "invited-accounts",
      label: "Invited academic staff accounts",
      description: "Provisioned staff accounts not yet activated by the academic staff member.",
      count: workflow.invitedStaffAccounts,
      href: `${routes.admin.staff}?status=INVITED`,
      icon: UserPlus,
      variant: workflow.invitedStaffAccounts > 0 ? ("info" as const) : ("neutral" as const)
    },
    {
      key: "incomplete-profiles",
      label: `Profiles below ${thresholdPercent}% completeness`,
      description: `Presentational profile completeness threshold (recorded profile fields, not academic merit).`,
      count: workflow.incompleteProfilesCount,
      href: `${routes.admin.analytics}?tab=staff`,
      icon: UserCheck,
      variant: "neutral" as const
    },
    {
      key: "failed-intelligence",
      label: "Failed intelligence jobs",
      description: "Background embedding or classification jobs requiring administrative inspection.",
      count: workflow.failedIntelligenceJobs,
      href: `${routes.admin.analytics}?tab=intelligence`,
      icon: workflow.failedIntelligenceJobs > 0 ? AlertTriangle : Cpu,
      variant:
        workflow.failedIntelligenceJobs > 0 ? ("destructive" as const) : ("neutral" as const)
    }
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-heading-4">Administrative action items</CardTitle>
        <CardDescription>
          Live operational counts across publication verification, intelligent classification review,
          staff onboarding, and background processing.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border" aria-label="Administrative action queue summary">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.key} className="py-3 first:pt-0 last:pb-0">
                <Link
                  href={item.href}
                  className="flex flex-col gap-2 rounded-md p-2 transition-surface duration-fast hover:bg-hover-background sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 rounded-md bg-muted p-2 text-muted-foreground"
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-medium text-foreground">{item.label}</p>
                      <p className="text-body-sm text-muted-foreground">{item.description}</p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                    <Badge variant={item.variant} className="tabular-nums">
                      {item.count}
                    </Badge>
                    <ArrowRight aria-hidden="true" className="size-4 text-muted-foreground" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
