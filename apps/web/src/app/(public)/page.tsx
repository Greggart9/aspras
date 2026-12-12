import type { Metadata } from "next";
import { getConfiguredPublicBaseUrl, site } from "@/config/site";
import { AboutSection } from "@/features/home/components/about-section";
import { HeroSection } from "@/features/home/components/hero-section";
import { HomeDynamicSections } from "@/features/home/components/home-dynamic-sections";
import { ResearchDiscoveryCta } from "@/features/home/components/research-discovery-cta";
import { serializeJsonLd } from "@/lib/json-ld";
import { fetchServerPublicHomepage } from "@/services/public.service";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const publicBaseUrl = getConfiguredPublicBaseUrl();

  return {
    title: site.homepageTitle,
    description: site.description,
    openGraph: {
      title: site.homepageTitle,
      description: site.description,
      siteName: site.name,
      type: "website",
      ...(publicBaseUrl ? { url: publicBaseUrl } : {})
    },
    ...(publicBaseUrl ? { alternates: { canonical: publicBaseUrl } } : {})
  };
}

export default async function PublicHomepage() {
  const result = await fetchServerPublicHomepage();
  const initialData = result.ok ? result.data : null;
  const publicBaseUrl = getConfiguredPublicBaseUrl();

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: site.name,
    alternateName: site.fullName,
    description: site.description,
    ...(publicBaseUrl ? { url: publicBaseUrl } : {})
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
      />
      <HeroSection
        faculties={initialData?.faculties ?? []}
        expertiseShortcuts={initialData?.expertiseAreas ?? []}
      />
      <HomeDynamicSections initialData={initialData} />
      <AboutSection />
      <ResearchDiscoveryCta />
    </>
  );
}
