import { ArrowRight, BookOpen } from "lucide-react";
import Link from "next/link";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import type { PublicResearcherCardData } from "@/features/home/types";

export interface ResearcherCardProps {
  researcher: PublicResearcherCardData;
}

export function ResearcherCard({ researcher }: ResearcherCardProps) {
  return (
    <Card className="flex h-full flex-col justify-between">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex items-start gap-3">
          <UserAvatar
            name={researcher.displayName}
            src={researcher.photoUrl}
            className="size-12 shrink-0"
          />
          <div className="min-w-0 space-y-0.5">
            <h3 className="wrap-anywhere text-heading-5 text-foreground">
              <Link
                href={`/staff/${researcher.id}`}
                className="underline-offset-4 hover:text-primary hover:underline"
              >
                {researcher.displayName}
              </Link>
            </h3>
            <p className="text-body-sm font-medium text-foreground">
              {researcher.academicRank}
            </p>
            <p className="truncate text-caption text-muted-foreground">
              {researcher.department.name} · {researcher.faculty.name}
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 space-y-3 pt-0">
        {researcher.researchInterests.length > 0 ? (
          <div className="flex flex-wrap gap-1.5" aria-label="Declared research interests">
            {researcher.researchInterests.map((interest) => (
              <Badge key={interest.id} variant="secondary" className="font-normal">
                {interest.name}
              </Badge>
            ))}
            {researcher.additionalInterestCount > 0 && (
              <Badge variant="outline" className="font-normal">
                +{researcher.additionalInterestCount} more
              </Badge>
            )}
          </div>
        ) : (
          <p className="text-caption text-muted-foreground">
            Research interests not yet declared.
          </p>
        )}

        {researcher.verifiedPublicationCount > 0 && (
          <p className="flex items-center gap-1.5 text-caption text-muted-foreground">
            <BookOpen aria-hidden="true" className="size-3.5 shrink-0" />
            <span>
              {researcher.verifiedPublicationCount} verified{" "}
              {researcher.verifiedPublicationCount === 1 ? "publication" : "publications"}
            </span>
          </p>
        )}
      </CardContent>

      <CardFooter className="border-t border-border pt-3">
        <Button asChild variant="ghost" size="sm" className="px-0 text-primary hover:bg-transparent">
          <Link href={`/staff/${researcher.id}`}>
            View profile
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
