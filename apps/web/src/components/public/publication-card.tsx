import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import type { PublicPublicationCardData } from "@/features/home/types";
import { PUBLICATION_TYPE_LABELS } from "@/features/publications/constants";

export interface PublicationCardProps {
  publication: PublicPublicationCardData;
}

export function PublicationCard({ publication }: PublicationCardProps) {
  return (
    <Card className="flex h-full flex-col justify-between">
      <CardHeader className="space-y-2 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {PUBLICATION_TYPE_LABELS[publication.publicationType]}
          </Badge>
          <StatusBadge status="verified" label="Verified" />
          {publication.publicationYear && (
            <span className="text-caption font-medium tabular-nums text-muted-foreground">
              {publication.publicationYear}
            </span>
          )}
        </div>

        <h3 className="wrap-anywhere text-heading-5 text-foreground">
          <Link
            href={`/publications/${publication.id}`}
            className="underline-offset-4 hover:text-primary hover:underline"
          >
            {publication.title}
          </Link>
        </h3>

        {publication.venue && (
          <p className="wrap-anywhere text-body-sm text-muted-foreground">{publication.venue}</p>
        )}
      </CardHeader>

      <CardContent className="flex-1 space-y-3 pt-0">
        {publication.authors.length > 0 && (
          <p className="text-body-sm text-foreground">
            <span className="sr-only">Authors: </span>
            {publication.authors.map((author, index) => (
              <span key={`${author.position}-${author.displayName}`}>
                {index > 0 && ", "}
                {author.publicProfileId ? (
                  <Link
                    href={`/staff/${author.publicProfileId}`}
                    className="underline-offset-4 hover:text-primary hover:underline"
                  >
                    {author.displayName}
                  </Link>
                ) : (
                  <span>{author.displayName}</span>
                )}
              </span>
            ))}
          </p>
        )}

        {publication.abstractExcerpt && (
          <p className="line-clamp-3 wrap-anywhere text-body-sm text-muted-foreground">
            {publication.abstractExcerpt}
          </p>
        )}

        {publication.keywords.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" role="list" aria-label="Keywords">
            {publication.keywords.map((keyword) => (
              <li key={keyword}>
                <Badge variant="secondary" className="font-normal">{keyword}</Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <CardFooter className="border-t border-border pt-3">
        <Button asChild variant="ghost" size="sm" className="px-0 text-primary hover:bg-transparent">
          <Link href={`/publications/${publication.id}`}>
            View publication
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
