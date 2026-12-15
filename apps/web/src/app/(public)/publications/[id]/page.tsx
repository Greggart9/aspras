import type { Metadata } from "next";
import Link from "@/components/motion/curtain-link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { routes } from "@/config/routes";
import { getConfiguredPublicBaseUrl, site } from "@/config/site";
import { PublicPublicationDetailView } from "@/features/publications/components/public/public-publication-detail";
import type { PublicationType } from "@/features/publications/constants";
import { serializeJsonLd } from "@/lib/json-ld";
import { fetchServerPublicPublicationDetail } from "@/services/public-publication.service";

export const dynamic = "force-dynamic";
const getPublicPublicationDetail = cache(fetchServerPublicPublicationDetail);

function resolveSchemaOrgType(type: PublicationType): string {
  switch (type) {
    case "JOURNAL_ARTICLE":
    case "CONFERENCE_PAPER":
      return "ScholarlyArticle";
    case "BOOK":
      return "Book";
    case "BOOK_CHAPTER":
      return "Chapter";
    default:
      return "CreativeWork";
  }
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const result = await getPublicPublicationDetail(id);

  // Never emit title or abstract metadata for unknown/draft/pending/rejected publications
  if (!result.ok) {
    return {
      title: `Research Publication | ${site.name}`,
      robots: { index: false, follow: false }
    };
  }

  const pub = result.data;
  const publicBaseUrl = getConfiguredPublicBaseUrl();
  const excerpt = pub.abstract
    ? pub.abstract.trim().replace(/\s+/g, " ").slice(0, 180)
    : `Verified research publication${pub.publicationYear ? ` (${pub.publicationYear})` : ""} on ${site.name}.`;

  return {
    title: `${pub.title} | ${site.name}`,
    description: excerpt,
    openGraph: {
      title: `${pub.title} | ${site.name}`,
      description: excerpt,
      siteName: site.name,
      type: "article",
      ...(publicBaseUrl ? { url: `${publicBaseUrl}/publications/${pub.id}` } : {})
    },
    ...(publicBaseUrl
      ? { alternates: { canonical: `${publicBaseUrl}/publications/${pub.id}` } }
      : {})
  };
}

export default async function PublicPublicationDetailPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await getPublicPublicationDetail(id);

  if (!result.ok) {
    if (result.status === 404 || result.status === 400) {
      notFound();
    }

    return (
      <PageContainer className="py-section-spacing">
        <Card>
          <CardContent className="space-y-4 p-0">
            <ErrorState
              title="Unable to load publication details"
              description="The research publication directory service is temporarily unavailable. Please try again shortly."
            />
            <div className="flex justify-center pb-6">
              <Button asChild variant="outline">
                <Link href={routes.publicPublications}>Return to research publications</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  const pub = result.data;
  const publicBaseUrl = getConfiguredPublicBaseUrl();

  const structuredData = {
    "@context": "https://schema.org",
    "@type": resolveSchemaOrgType(pub.publicationType),
    headline: pub.title,
    name: pub.title,
    ...(pub.publicationYear ? { datePublished: String(pub.publicationYear) } : {}),
    ...(pub.abstract ? { description: pub.abstract.trim().replace(/\s+/g, " ").slice(0, 300) } : {}),
    ...(pub.doiUrl ? { sameAs: pub.doiUrl, identifier: pub.doi } : {}),
    ...(pub.venue ? { isPartOf: { "@type": "Periodical", name: pub.venue } } : {}),
    author: pub.authors.map((a) => ({
      "@type": "Person",
      name: a.displayName,
      ...(a.publicProfileId && publicBaseUrl
        ? { url: `${publicBaseUrl}/staff/${a.publicProfileId}` }
        : {})
    })),
    ...(publicBaseUrl ? { url: `${publicBaseUrl}/publications/${pub.id}` } : {})
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
      />
      <PublicPublicationDetailView publication={pub} />
    </>
  );
}
