import { format } from "date-fns";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PUBLICATION_TYPE_LABELS,
  PUBLICATION_VENUE_LABELS
} from "@/features/publications/constants";
import type {
  AdminPublicationDetail,
  PotentialDuplicateItem,
  StaffPublicationDetail
} from "@/features/publications/types";
import { PublicationReviewHistory } from "./publication-review-history";
import { PublicationStatusBadge } from "./publication-status-badge";

export interface PublicationDetailsProps {
  publication: StaffPublicationDetail | AdminPublicationDetail;
  potentialDuplicates?: PotentialDuplicateItem[];
  showReviewHistory?: boolean;
}

export function PublicationDetails({
  publication,
  potentialDuplicates = [],
  showReviewHistory = true
}: PublicationDetailsProps) {
  const venueLabel = PUBLICATION_VENUE_LABELS[publication.publicationType];

  return (
    <div className="space-y-dashboard-gap">
      {potentialDuplicates.length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle aria-hidden="true" className="size-4" />
          <AlertTitle>Potential duplicate indicators</AlertTitle>
          <AlertDescription>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              {potentialDuplicates.map((dup, index) => (
                <li key={`${dup.publicationId ?? "hidden"}-${index}`}>
                  <span>{dup.message}</span>
                  {dup.title && (
                    <span className="ml-1 font-medium text-foreground">
                      “{dup.title}”{dup.publicationYear ? ` (${dup.publicationYear})` : ""}
                      {dup.status ? ` — ${dup.status}` : ""}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <PublicationStatusBadge status={publication.status} />
            <Badge variant="outline">
              {PUBLICATION_TYPE_LABELS[publication.publicationType]}
            </Badge>
            {publication.submissionRevision > 0 && (
              <span className="text-caption text-muted-foreground">
                Revision {publication.submissionRevision}
              </span>
            )}
          </div>
          <CardTitle className="wrap-anywhere text-heading-md">{publication.title}</CardTitle>
          <CardDescription>
            Submitted by {publication.submittedBy.displayName} ({publication.submittedBy.academicRank} ·{" "}
            {publication.submittedBy.department.name}, {publication.submittedBy.faculty.name})
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <dt className="text-caption font-medium text-muted-foreground">{venueLabel}</dt>
              <dd className="wrap-anywhere text-body-sm font-medium text-foreground">
                {publication.venue ?? "Not provided"}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-caption font-medium text-muted-foreground">Publication year</dt>
              <dd className="text-body-sm font-medium text-foreground">
                {publication.publicationYear ?? "Not provided"}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-caption font-medium text-muted-foreground">DOI</dt>
              <dd className="text-body-sm">
                {publication.doi && publication.doiUrl ? (
                  <a
                    href={publication.doiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline break-all"
                  >
                    <span>{publication.doi}</span>
                    <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ) : (
                  <span className="text-muted-foreground">Not provided</span>
                )}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-caption font-medium text-muted-foreground">External URL</dt>
              <dd className="text-body-sm">
                {publication.publicationUrl ? (
                  <a
                    href={publication.publicationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline break-all"
                  >
                    <span>Open publication link</span>
                    <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ) : (
                  <span className="text-muted-foreground">Not provided</span>
                )}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-caption font-medium text-muted-foreground">Submitted</dt>
              <dd className="text-body-sm text-foreground">
                {publication.submittedAt
                  ? format(new Date(publication.submittedAt), "PPP p")
                  : "Not yet submitted"}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-caption font-medium text-muted-foreground">Verified</dt>
              <dd className="text-body-sm text-foreground">
                {publication.verifiedAt
                  ? format(new Date(publication.verifiedAt), "PPP p")
                  : "Not verified"}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-heading-sm">Abstract</CardTitle>
        </CardHeader>
        <CardContent>
          {publication.abstract ? (
            <p className="whitespace-pre-line wrap-anywhere text-body-sm leading-relaxed text-foreground">
              {publication.abstract}
            </p>
          ) : (
            <p className="text-body-sm text-muted-foreground">No abstract provided.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-heading-sm">Authors ({publication.authors.length})</CardTitle>
          <CardDescription>Ordered publication authorship list.</CardDescription>
        </CardHeader>
        <CardContent>
          {publication.authors.length === 0 ? (
            <p className="text-body-sm text-muted-foreground">No authors listed.</p>
          ) : (
            <ol className="divide-y divide-border" aria-label="Ordered authors">
              {publication.authors.map((author) => (
                <li
                  key={author.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-caption font-semibold text-muted-foreground">
                        #{author.position}
                      </span>
                      <span className="text-body-sm font-medium text-foreground">
                        {author.displayName}
                      </span>
                      <Badge variant={author.kind === "INTERNAL" ? "secondary" : "outline"}>
                        {author.kind === "INTERNAL" ? "Internal staff" : "External author"}
                      </Badge>
                      {author.isCorresponding && (
                        <Badge variant="outline">Corresponding</Badge>
                      )}
                    </div>
                    {author.kind === "INTERNAL" && author.departmentName && (
                      <p className="text-caption text-muted-foreground">
                        {author.academicRank ? `${author.academicRank} · ` : ""}
                        {author.departmentName}
                      </p>
                    )}
                    {author.kind === "EXTERNAL" && author.affiliation && (
                      <p className="text-caption text-muted-foreground">{author.affiliation}</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-heading-sm">Author-provided keywords</CardTitle>
        </CardHeader>
        <CardContent>
          {publication.keywords.length === 0 ? (
            <p className="text-body-sm text-muted-foreground">No keywords provided.</p>
          ) : (
            <ul className="flex flex-wrap gap-2" aria-label="Keywords">
              {publication.keywords.map((keyword) => (
                <li key={keyword}>
                  <Badge variant="secondary" className="font-normal">
                    {keyword}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {showReviewHistory && <PublicationReviewHistory reviews={publication.reviews} />}
    </div>
  );
}
