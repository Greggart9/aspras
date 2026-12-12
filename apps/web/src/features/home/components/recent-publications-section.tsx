import { ArrowRight, BookOpen } from "lucide-react";
import Link from "next/link";
import { PublicSection } from "@/components/public/public-section";
import { PublicationCard } from "@/components/public/publication-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { routes } from "@/config/routes";
import type { PublicPublicationCardData } from "@/features/home/types";

export interface RecentPublicationsSectionProps {
  publications: PublicPublicationCardData[];
}

export function RecentPublicationsSection({ publications }: RecentPublicationsSectionProps) {
  return (
    <PublicSection
      id="recent-publications"
      title="Recent research publications"
      description="Explore recently verified scholarly contributions from academic staff across the university."
      muted
      action={
        <Button asChild variant="outline" size="sm">
          <Link href={routes.publicPublications}>
            View all publications
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      }
    >
      {publications.length === 0 ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              icon={<BookOpen aria-hidden="true" className="size-5" />}
              title="No verified publications yet"
              description="Verified research publications will appear here as they are approved."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {publications.map((publication) => (
            <PublicationCard key={publication.id} publication={publication} />
          ))}
        </div>
      )}
    </PublicSection>
  );
}
