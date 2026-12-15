import { ArrowRight, BookOpen } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { PublicSection } from "@/components/public/public-section";
import { PublicationCard } from "@/components/public/publication-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { routes } from "@/config/routes";
import type { PublicPublicationCardData } from "@/features/home/types";

export interface ResearchContributionsSectionProps {
  publications: PublicPublicationCardData[];
  totalVerifiedPublications: number;
}

export function ResearchContributionsSection({
  publications,
  totalVerifiedPublications
}: ResearchContributionsSectionProps) {
  return (
    <PublicSection
      id="research-contributions"
      title="Research contributions and scholarly activity"
      description={
        totalVerifiedPublications > 0
          ? `Explore recent administratively verified publications enriching university academic staff profiles (${totalVerifiedPublications} verified institutional ${totalVerifiedPublications === 1 ? "record" : "records"}).`
          : "Explore administratively verified publications linked to university academic staff profiles."
      }
      muted
      action={
        <Button asChild variant="outline" size="sm">
          <Link href={routes.publicPublications}>
            Browse research publications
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
              title="No verified publications are published yet"
              description="Verified scholarly contributions linked to academic staff profiles will appear here once approved."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {publications.map((publication) => (
            <PublicationCard key={publication.id} publication={publication} />
          ))}
        </div>
      )}
    </PublicSection>
  );
}
