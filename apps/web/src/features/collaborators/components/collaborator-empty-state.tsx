import { UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { routes } from "@/config/routes";
import type { CollaboratorAvailabilityStatus } from "@/features/collaborators/types";

export interface CollaboratorEmptyStateProps {
  availability: CollaboratorAvailabilityStatus;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

export function CollaboratorEmptyState({
  availability,
  hasActiveFilters,
  onClearFilters
}: CollaboratorEmptyStateProps) {
  if (availability === "INSUFFICIENT_PROFILE_INFORMATION") {
    return (
      <Card>
        <CardContent className="p-0">
          <EmptyState
            icon={<UserPlus aria-hidden="true" className="size-5" />}
            title="Build your academic profile to discover relevant collaborators"
            description="Add your areas of specialization, teaching interests, and research interests to receive more relevant collaborator recommendations. Verified publications are not required."
            primaryAction={
              <Button asChild size="sm">
                <Link href={routes.dashboard.profile}>Update academic profile</Link>
              </Button>
            }
            secondaryAction={
              <Button asChild variant="outline" size="sm">
                <Link href={routes.staffDirectory}>Browse academic staff</Link>
              </Button>
            }
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-0">
        <EmptyState
          icon={<Users aria-hidden="true" className="size-5" />}
          title="No relevant collaborators found yet"
          description={
            hasActiveFilters
              ? "No eligible academic colleagues match your active category or filter combination. Try clearing filters or adjusting your academic interests."
              : "Try updating your areas of specialization, teaching focus, or declared research interests, or explore the full university academic staff directory."
          }
          primaryAction={
            hasActiveFilters ? (
              <Button type="button" size="sm" onClick={onClearFilters}>
                Clear filters
              </Button>
            ) : (
              <Button asChild size="sm">
                <Link href={routes.dashboard.profile}>Update academic profile</Link>
              </Button>
            )
          }
          secondaryAction={
            <Button asChild variant="outline" size="sm">
              <Link href={routes.staffDirectory}>Browse academic staff</Link>
            </Button>
          }
        />
      </CardContent>
    </Card>
  );
}
