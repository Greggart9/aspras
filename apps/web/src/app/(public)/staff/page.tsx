import type { Metadata } from "next";
import { getConfiguredPublicBaseUrl, site } from "@/config/site";
import { PublicStaffDirectory } from "@/features/staff/components/public/public-staff-directory";
import type {
  PublicStaffDirectoryParams,
  PublicStaffSearchMode,
  PublicStaffSortOption
} from "@/features/staff/public-types";
import { PUBLIC_STAFF_SEARCH_MAX_LENGTH } from "@/config/navigation";
import {
  fetchServerPublicStaffDirectory,
  fetchServerPublicStaffFilters
} from "@/services/public-staff.service";

export const dynamic = "force-dynamic";

type RawSearchParams = Record<string, string | string[] | undefined>;

function readStringParam(params: RawSearchParams, key: string): string | undefined {
  const raw = params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function parseDirectoryParams(raw: RawSearchParams): PublicStaffDirectoryParams {
  const q = readStringParam(raw, "q")
    ?.replace(/\s+/g, " ")
    .slice(0, PUBLIC_STAFF_SEARCH_MAX_LENGTH);
  const rawMode = readStringParam(raw, "mode");
  const mode: PublicStaffSearchMode = rawMode === "intelligent" ? "intelligent" : "standard";
  const facultyId = readStringParam(raw, "facultyId");
  const departmentId = readStringParam(raw, "departmentId");
  const rank = readStringParam(raw, "rank");
  const specialization = readStringParam(raw, "specialization")?.replace(/\s+/g, " ").slice(0, 100);
  const researchArea = readStringParam(raw, "researchArea");
  const publicationResearchAreaId = readStringParam(raw, "publicationResearchAreaId");
  const rawSort = readStringParam(raw, "sort");
  const sort: PublicStaffSortOption | undefined =
    rawSort === "relevance" || rawSort === "name_asc" || rawSort === "name_desc"
      ? rawSort
      : undefined;

  const rawPage = Number(readStringParam(raw, "page") ?? "1");
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawLimit = Number(readStringParam(raw, "limit") ?? "12");
  const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 50 ? rawLimit : 12;

  return {
    q,
    mode,
    facultyId,
    departmentId,
    rank,
    specialization,
    researchArea,
    publicationResearchAreaId,
    sort,
    page,
    limit
  };
}

export async function generateMetadata({
  searchParams
}: {
  searchParams: Promise<RawSearchParams>;
}): Promise<Metadata> {
  const resolved = await searchParams;
  const parsed = parseDirectoryParams(resolved);
  const publicBaseUrl = getConfiguredPublicBaseUrl();
  const hasVariantParams = Boolean(
    parsed.q ||
      parsed.mode === "intelligent" ||
      parsed.facultyId ||
      parsed.departmentId ||
      parsed.rank ||
      parsed.specialization ||
      parsed.researchArea ||
      parsed.publicationResearchAreaId ||
      (parsed.page && parsed.page > 1) ||
      parsed.sort
  );

  return {
    title: `Academic Staff Directory | ${site.name}`,
    description:
      "Find university academic staff by name, faculty, department, rank, and areas of specialization. Explore comprehensive academic profiles and verified research contributions.",
    // Keep main /staff directory indexable while avoiding unbounded filter/pagination URL indexing
    ...(hasVariantParams ? { robots: { index: false, follow: true } } : {}),
    ...(publicBaseUrl ? { alternates: { canonical: `${publicBaseUrl}/staff` } } : {})
  };
}

export default async function PublicStaffDirectoryPage({
  searchParams
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const resolved = await searchParams;
  const parsedParams = parseDirectoryParams(resolved);

  const [directoryResult, filtersResult] = await Promise.all([
    fetchServerPublicStaffDirectory(parsedParams),
    fetchServerPublicStaffFilters()
  ]);

  return (
    <PublicStaffDirectory
      initialParams={parsedParams}
      initialData={directoryResult.ok ? directoryResult.data : null}
      initialFilters={filtersResult.ok ? filtersResult.data : null}
    />
  );
}
