import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/page-container";
import { site } from "@/config/site";
import { CollaboratorRecommendations } from "@/features/collaborators/components/collaborator-recommendations";
import type {
  CollaboratorCategory,
  CollaboratorRecommendationsParams
} from "@/features/collaborators/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Discover Collaborators | ${site.name}`,
  robots: { index: false, follow: false }
};

type RawSearchParams = Record<string, string | string[] | undefined>;

const VALID_CATEGORIES = new Set<CollaboratorCategory>([
  "all",
  "new",
  "previous_coauthors",
  "cross_department",
  "cross_faculty"
]);

function readParam(params: RawSearchParams, key: string): string | undefined {
  const raw = params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function parseParams(raw: RawSearchParams): CollaboratorRecommendationsParams {
  const rawCategory = readParam(raw, "category") as CollaboratorCategory | undefined;
  const category: CollaboratorCategory =
    rawCategory && VALID_CATEGORIES.has(rawCategory) ? rawCategory : "all";

  const rawPage = Number(readParam(raw, "page") ?? "1");
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawLimit = Number(readParam(raw, "limit") ?? "12");
  const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 50 ? rawLimit : 12;

  return {
    category,
    facultyId: readParam(raw, "facultyId"),
    departmentId: readParam(raw, "departmentId"),
    rank: readParam(raw, "rank"),
    specialization: readParam(raw, "specialization")?.slice(0, 100),
    researchArea: readParam(raw, "researchArea"),
    publicationResearchAreaId: readParam(raw, "publicationResearchAreaId"),
    page,
    limit
  };
}

export default async function CollaboratorsPage({
  searchParams
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const resolved = await searchParams;
  const initialParams = parseParams(resolved);

  return (
    <PageContainer className="py-6">
      <CollaboratorRecommendations initialParams={initialParams} />
    </PageContainer>
  );
}
