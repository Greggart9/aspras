import { ArrowLeft, ArrowRight, ExternalLink, FlaskConical, Tag } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { PageContainer } from "@/components/layout/page-container";
import { PublicationCard } from "@/components/public/publication-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { buildPublicPublicationFilterHref } from "@/config/navigation";
import { routes } from "@/config/routes";
import { PUBLICATION_TYPE_LABELS } from "@/features/publications/constants";
import type { PublicPublicationDetail } from "@/features/publications/public-types";
import { formatBibliographicReference } from "@/features/publications/reference-formatter";
import { PublicationReferenceCard } from "./publication-reference-card";

export interface PublicPublicationDetailViewProps {
  publication: PublicPublicationDetail;
}

export function PublicPublicationDetailView({ publication }: PublicPublicationDetailViewProps) {
  const referenceText = formatBibliographicReference({
    authors: publication.authors,
    publicationYear: publication.publicationYear,
    title: publication.title,
    venue: publication.venue,
    doiUrl: publication.doiUrl,
    publicationUrl: publication.publicationUrl
  });

  const typeLabel = PUBLICATION_TYPE_LABELS[publication.publicationType];

  return (
    <div className="bg-background py-8 md:py-10">
      <PageContainer className="space-y-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href={routes.home}>Home</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href={routes.publicPublications}>Research Publications</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Publication details</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        {/* Main Header */}
        <header className="space-y-4 rounded-lg border border-border bg-surface-raised p-6 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{typeLabel}</Badge>
            <StatusBadge status="verified" label="Verified publication record" />
            {publication.publicationYear && (
              <Badge variant="secondary" className="tabular-nums font-normal">
                {publication.publicationYear}
              </Badge>
            )}
          </div>

          <h1 className="wrap-anywhere font-serif text-heading-1 font-medium tracking-tight text-foreground md:text-display-sm">
            {publication.title}
          </h1>

          {publication.venue && (
            <p className="wrap-anywhere text-body-lg text-muted-foreground">{publication.venue}</p>
          )}

          <p className="text-caption text-muted-foreground">
            This publication record has been reviewed and accepted by a university administrator.
          </p>

          {(publication.doiUrl || publication.publicationUrl) && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {publication.doiUrl && publication.doi && (
                <Button asChild size="sm">
                  <a href={publication.doiUrl} target="_blank" rel="noopener noreferrer">
                    <span>DOI: {publication.doi}</span>
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </Button>
              )}
              {publication.publicationUrl && (
                <Button asChild variant="outline" size="sm">
                  <a href={publication.publicationUrl} target="_blank" rel="noopener noreferrer">
                    <span>View original publication</span>
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </Button>
              )}
            </div>
          )}
        </header>

        <div className="grid gap-6 lg:grid-cols-[2fr_1fr] lg:items-start">
          {/* Primary Content Column */}
          <div className="min-w-0 space-y-6">
            {/* Complete Abstract */}
            <Card>
              <CardHeader>
                <CardTitle className="text-heading-5">Abstract</CardTitle>
              </CardHeader>
              <CardContent>
                {publication.abstract ? (
                  <p className="whitespace-pre-line wrap-anywhere text-body-md leading-relaxed text-foreground">
                    {publication.abstract}
                  </p>
                ) : (
                  <p className="text-body-sm text-muted-foreground">
                    No abstract is available for this publication record.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Ordered Authorship */}
            <Card>
              <CardHeader>
                <CardTitle className="text-heading-5">Authors ({publication.authors.length})</CardTitle>
                <CardDescription>
                  Displayed in stored bibliographic author order. Publicly discoverable university
                  academic staff link to their academic profiles.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ol className="divide-y divide-border" aria-label="Ordered publication authors">
                  {publication.authors.map((author) => (
                    <li
                      key={`${author.position}-${author.displayName}`}
                      className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-6 shrink-0 text-caption font-medium tabular-nums text-muted-foreground">
                          {author.position}.
                        </span>
                        {author.publicProfileId ? (
                          <UserAvatar
                            name={author.displayName}
                            src={author.photoUrl}
                            className="size-10 shrink-0"
                          />
                        ) : null}
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            {author.publicProfileId ? (
                              <Link
                                href={`/staff/${author.publicProfileId}`}
                                className="wrap-anywhere text-body-sm font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline"
                              >
                                {author.displayName}
                              </Link>
                            ) : (
                              <span className="wrap-anywhere text-body-sm font-medium text-foreground">
                                {author.displayName}
                              </span>
                            )}
                            {author.isCorresponding && (
                              <Badge variant="outline" className="text-caption font-normal">
                                Corresponding author
                              </Badge>
                            )}
                            {author.kind === "EXTERNAL" && (
                              <Badge variant="secondary" className="text-caption font-normal">
                                External contributor
                              </Badge>
                            )}
                          </div>

                          {author.publicProfileId && author.academicRank && author.department && (
                            <p className="truncate text-caption text-muted-foreground">
                              {author.academicRank} · {author.department.name}
                              {author.faculty ? ` · ${author.faculty.name}` : ""}
                            </p>
                          )}

                          {author.kind === "EXTERNAL" && author.affiliation && (
                            <p className="truncate text-caption text-muted-foreground">
                              {author.affiliation}
                            </p>
                          )}
                        </div>
                      </div>

                      {author.publicProfileId && (
                        <Button asChild variant="ghost" size="sm" className="shrink-0 self-start sm:self-center">
                          <Link href={`/staff/${author.publicProfileId}`}>
                            View academic profile
                            <ArrowRight aria-hidden="true" className="size-3.5" />
                          </Link>
                        </Button>
                      )}
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>

            {/* Copyable Reference */}
            <PublicationReferenceCard referenceText={referenceText} />
          </div>

          {/* Right Sidebar: Bibliographic Details, Keywords, Research Areas */}
          <aside className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-heading-5">Bibliographic details</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="space-y-3 text-body-sm">
                  <div>
                    <dt className="text-caption font-medium text-muted-foreground">
                      Publication type
                    </dt>
                    <dd className="font-medium text-foreground">{typeLabel}</dd>
                  </div>
                  <div>
                    <dt className="text-caption font-medium text-muted-foreground">
                      Publication year
                    </dt>
                    <dd className="tabular-nums text-foreground">
                      {publication.publicationYear ?? "Not specified"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption font-medium text-muted-foreground">
                      Venue / Publisher
                    </dt>
                    <dd className="wrap-anywhere text-foreground">
                      {publication.venue ?? "Not specified"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption font-medium text-muted-foreground">DOI</dt>
                    <dd className="wrap-anywhere text-foreground">
                      {publication.doi && publication.doiUrl ? (
                        <a
                          href={publication.doiUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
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
                  {publication.publicationUrl && (
                    <div>
                      <dt className="text-caption font-medium text-muted-foreground">
                        Original source
                      </dt>
                      <dd className="wrap-anywhere">
                        <a
                          href={publication.publicationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                        >
                          <span>View original publication</span>
                          <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                          <span className="sr-only">(opens in a new tab)</span>
                        </a>
                      </dd>
                    </div>
                  )}
                </dl>
              </CardContent>
            </Card>

            {(publication.keywords.length > 0 ||
              (publication.extractedKeywords && publication.extractedKeywords.length > 0)) && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-heading-5">
                    <Tag aria-hidden="true" className="size-4 text-primary" />
                    Keywords
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {publication.keywords.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-caption font-medium text-muted-foreground">
                        Author-provided keywords
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {publication.keywords.map((keyword) => (
                          <Link
                            key={keyword}
                            href={buildPublicPublicationFilterHref({ q: keyword })}
                            className="rounded-md border border-border bg-surface px-2.5 py-1 text-caption text-foreground transition-colors hover:border-primary/40 hover:bg-accent"
                          >
                            {keyword}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {publication.extractedKeywords && publication.extractedKeywords.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-caption font-medium text-muted-foreground">
                        Confirmed extracted keywords
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {publication.extractedKeywords.map((keyword) => (
                          <Link
                            key={keyword}
                            href={buildPublicPublicationFilterHref({ q: keyword })}
                            className="rounded-md border border-border bg-muted/40 px-2.5 py-1 text-caption text-foreground transition-colors hover:border-primary/40 hover:bg-accent"
                          >
                            {keyword}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {publication.researchAreas.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-heading-5">
                    <FlaskConical aria-hidden="true" className="size-4 text-primary" />
                    Research areas
                  </CardTitle>
                  <CardDescription>
                    {publication.researchAreas.some((a) => a.source === "MODEL")
                      ? "Confirmed research classifications, including categories identified through intelligent research classification and reviewed by administrators."
                      : "Confirmed publication research classifications."}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-1.5">
                    {publication.researchAreas.map((area) => (
                      <Link
                        key={area.id}
                        href={buildPublicPublicationFilterHref({ researchArea: area.id })}
                        className="rounded-md border border-border bg-surface px-2.5 py-1 text-caption text-foreground transition-colors hover:border-primary/40 hover:bg-accent"
                      >
                        {area.name}
                      </Link>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </aside>
        </div>

        {/* Related Verified Publications */}
        {publication.relatedPublications.length > 0 && (
          <>
            <Separator />
            <section aria-labelledby="related-publications-heading" className="space-y-4">
              <div className="space-y-1">
                <h2
                  id="related-publications-heading"
                  className="text-heading-3 font-semibold text-foreground"
                >
                  Related verified publications
                </h2>
                <p className="text-body-sm text-muted-foreground">
                  Verified university publications sharing assigned research areas, author-provided
                  keywords, or internal academic staff co-authors.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {publication.relatedPublications.map((item) => (
                  <PublicationCard key={item.id} publication={item} />
                ))}
              </div>
            </section>
          </>
        )}

        <div className="border-t border-border pt-4">
          <Button asChild variant="outline" size="sm">
            <Link href={routes.publicPublications}>
              <ArrowLeft aria-hidden="true" className="size-4" />
              Back to research publications
            </Link>
          </Button>
        </div>
      </PageContainer>
    </div>
  );
}
