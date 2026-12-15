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
import { PublicStaffProfileView } from "@/features/staff/components/public/public-staff-profile";
import { serializeJsonLd } from "@/lib/json-ld";
import { fetchServerPublicStaffProfile } from "@/services/public-staff.service";

export const dynamic = "force-dynamic";
const getPublicStaffProfile = cache(fetchServerPublicStaffProfile);

export async function generateMetadata({
  params
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const result = await getPublicStaffProfile(id);

  // Never emit private staff names or metadata for unknown/ineligible profiles
  if (!result.ok) {
    return {
      title: `Academic Profile | ${site.name}`,
      robots: { index: false, follow: false }
    };
  }

  const profile = result.data;
  const publicBaseUrl = getConfiguredPublicBaseUrl();
  const title = `${profile.displayName} — ${profile.academicRank} | ${site.name}`;
  const description = `Explore the academic profile, qualifications, areas of specialization, teaching focus, and verified research contributions of ${profile.displayName} (${profile.department.name}, ${profile.faculty.name}).`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: site.name,
      type: "profile",
      ...(publicBaseUrl ? { url: `${publicBaseUrl}/staff/${profile.id}` } : {})
    },
    ...(publicBaseUrl ? { alternates: { canonical: `${publicBaseUrl}/staff/${profile.id}` } } : {})
  };
}

export default async function PublicStaffProfilePage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await getPublicStaffProfile(id);

  if (!result.ok) {
    if (result.status === 404 || result.status === 400) {
      notFound();
    }

    return (
      <PageContainer className="py-section-spacing">
        <Card>
          <CardContent className="space-y-4 p-0">
            <ErrorState
              title="Unable to load academic profile"
              description="The academic staff directory service is temporarily unavailable. Please try again shortly."
            />
            <div className="flex justify-center pb-6">
              <Button asChild variant="outline">
                <Link href={routes.staffDirectory}>Return to academic staff directory</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  const profile = result.data;
  const publicBaseUrl = getConfiguredPublicBaseUrl();

  // Minimal accurate Person structured data strictly from authorized public fields (never email/office/staffCode)
  const personStructuredData = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: profile.displayName,
    jobTitle: profile.academicRank,
    ...(site.institutionName
      ? {
          affiliation: {
            "@type": "CollegeOrUniversity",
            name: site.institutionName
          }
        }
      : {}),
    ...(profile.professionalLinks.websiteUrl ? { sameAs: [profile.professionalLinks.websiteUrl] } : {}),
    ...(publicBaseUrl ? { url: `${publicBaseUrl}/staff/${profile.id}` } : {})
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(personStructuredData) }}
      />
      <PublicStaffProfileView profile={profile} />
    </>
  );
}
