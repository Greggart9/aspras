import { ArrowRight, ExternalLink } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import type { PublicPublicationCardData } from "@/features/home/types";
import { PUBLICATION_TYPE_LABELS } from "@/features/publications/constants";

export interface PublicationCardProps {
  publication: PublicPublicationCardData;
}

const MAX_CARD_AUTHORS = 5;

export function PublicationCard({ publication }: PublicationCardProps) {
  const visibleAuthors = publication.authors.slice(0, MAX_CARD_AUTHORS);
  const additionalAuthorCount = Math.max(0, publication.authors.length - visibleAuthors.length);

  return (
    <Card className="group flex h-full flex-col justify-between transition-interactive duration-normal hover:border-border-strong/50 hover:shadow-sm">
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
        {visibleAuthors.length > 0 && (
          <p className="text-body-sm text-foreground">
            <span className="sr-only">Authors: </span>
            {visibleAuthors.map((author, index) => (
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
            {additionalAuthorCount > 0 && (
              <span className="text-muted-foreground">
                {" "}
                +{additionalAuthorCount} more
              </span>
            )}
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

      <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <Button asChild variant="ghost" size="sm" className="px-0 text-primary hover:bg-transparent">
          <Link href={`/publications/${publication.id}`} className="group/link">
            View publication
            <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-fast group-hover/link:translate-x-0.5" />
          </Link>
        </Button>

        {(publication.doi || publication.publicationUrl) && (
          <div className="flex flex-wrap items-center gap-3 text-caption">
            {publication.doi && (
              <a
                href={`https://doi.org/${encodeURIComponent(publication.doi)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
              >
                <span>DOI</span>
                <ExternalLink aria-hidden="true" className="size-3" />
                <span className="sr-only">Open DOI {publication.doi} in a new tab</span>
              </a>
            )}
            {publication.publicationUrl && (
              <a
                href={publication.publicationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
              >
                <span>External link</span>
                <ExternalLink aria-hidden="true" className="size-3" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            )}
          </div>
        )}
      </CardFooter>
    </Card>
  );
}
