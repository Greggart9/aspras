import { ArrowRight, UsersRound } from "lucide-react";
import Link from "next/link";
import { PublicSection } from "@/components/public/public-section";
import { ResearcherCard } from "@/components/public/researcher-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { routes } from "@/config/routes";
import type { PublicResearcherCardData } from "@/features/home/types";

export interface FeaturedResearchersSectionProps {
  researchers: PublicResearcherCardData[];
}

export function FeaturedResearchersSection({ researchers }: FeaturedResearchersSectionProps) {
  return (
    <PublicSection
      id="featured-researchers"
      title="Featured researchers"
      description="Discover academic staff and explore their research interests and professional profiles."
      action={
        <Button asChild variant="outline" size="sm">
          <Link href={routes.staffDirectory}>
            View all researchers
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      }
    >
      {researchers.length === 0 ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              icon={<UsersRound aria-hidden="true" className="size-5" />}
              title="No public researcher profiles yet"
              description="Academic researcher profiles will appear here when they become publicly available."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {researchers.map((researcher) => (
            <ResearcherCard key={researcher.id} researcher={researcher} />
          ))}
        </div>
      )}
    </PublicSection>
  );
}
