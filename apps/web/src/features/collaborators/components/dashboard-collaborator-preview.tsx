"use client";

import { ArrowRight, Sparkles, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { useCollaboratorDashboardPreview } from "@/features/collaborators/hooks/use-collaborators";
import { CollaboratorRecommendationCard } from "./collaborator-recommendation-card";

export function DashboardCollaboratorPreview() {
  const previewQuery = useCollaboratorDashboardPreview();
  const data = previewQuery.data;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-heading-4">
            <Sparkles aria-hidden="true" className="size-4 text-primary" />
            <span>Potential research collaborators</span>
          </CardTitle>
          <CardDescription>
            Academic colleagues with related profile expertise, shared research interests, or
            confirmed research areas.
          </CardDescription>
        </div>

        <Button asChild variant="outline" size="sm">
          <Link href={routes.dashboard.collaborators}>
            View all recommendations
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent>
        {previewQuery.isLoading ? (
          <div className="grid gap-4 md:grid-cols-3" aria-label="Loading collaborator preview">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Skeleton key={idx} className="h-60 w-full rounded-lg" />
            ))}
          </div>
        ) : previewQuery.isError || !data ? (
          <ErrorState
            title="Collaborator recommendations unavailable"
            description="We could not load your collaborator preview right now."
            onRetry={() => void previewQuery.refetch()}
          />
        ) : data.recommendation.availability === "INSUFFICIENT_PROFILE_INFORMATION" ? (
          <EmptyState
            icon={<UserPlus aria-hidden="true" className="size-5" />}
            title="Build your academic profile to discover relevant collaborators"
            description="Add your areas of specialization, teaching interests, and research interests to receive personalized collaborator recommendations."
            primaryAction={
              <Button asChild size="sm">
                <Link href={routes.dashboard.profile}>Edit academic profile</Link>
              </Button>
            }
          />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={<Users aria-hidden="true" className="size-5" />}
            title="No relevant collaborators found yet"
            description="Explore the university academic staff directory or update your profile interests."
            primaryAction={
              <Button asChild size="sm" variant="outline">
                <Link href={routes.staffDirectory}>Browse academic staff</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {data.items.slice(0, 3).map((candidate) => (
              <CollaboratorRecommendationCard
                key={candidate.id}
                candidate={candidate}
                compact
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
