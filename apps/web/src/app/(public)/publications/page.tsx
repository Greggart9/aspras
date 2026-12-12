import type { Metadata } from "next";
import { getConfiguredPublicBaseUrl, site } from "@/config/site";
import { PublicPublicationDirectory } from "@/features/publications/components/public/public-publication-directory";
import {
  PUBLICATION_TYPES,
  type PublicationType
} from "@/features/publications/constants";
import type {
  PublicPublicationDirectoryParams,
  PublicPublicationSortOption
} from "@/features/publications/public-types";
import {
  fetchServerPublicPublicationDirectory,
  fetchServerPublicPublicationFilters
} from "@/services/public-publication.service";

export const dynamic = "force-dynamic";

type RawSearchParams = Record<string, string | string[] | undefined>;

function readStringParam(params: RawSearchParams, key: string): string | undefined {
  const raw = params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function readYearParam(params: RawSearchParams, key: string): number | undefined {
  const raw = readStringParam(params, key);
  if (!raw) return undefined;
  const num = Number(raw);
  const currentYear = new Date().getUTCFullYear();
  if (Number.isInteger(num) && num >= 1950 && num <= currentYear) {
    return num;
  }
  return undefined;
}

function parsePublicationDirectoryParams(raw: RawSearchParams): PublicPublicationDirectoryParams {
  const q = readStringParam(raw, "q")?.replace(/\s+/g, " ").slice(0, 150);
  const rawType = readStringParam(raw, "type");
  const type =
    rawType && (PUBLICATION_TYPES as readonly string[]).includes(rawType)
      ? (rawType as PublicationType)
      : undefined;

  const year = readYearParam(raw, "year");
  const fromYear = year === undefined ? readYearParam(raw, "fromYear") : undefined;
  const toYear = year === undefined ? readYearParam(raw, "toYear") : undefined;
  const validRange =
    fromYear !== undefined && toYear !== undefined && fromYear > toYear
      ? { fromYear: undefined, toYear: undefined }
      : { fromYear, toYear };

  const facultyId = readStringParam(raw, "facultyId");
  const departmentId = readStringParam(raw, "departmentId");
  const authorId = readStringParam(raw, "authorId");
  const researchArea = readStringParam(raw, "researchArea");

  const rawSort = readStringParam(raw, "sort");
  const sort: PublicPublicationSortOption | undefined =
    rawSort === "relevance" ||
    rawSort === "year_desc" ||
    rawSort === "year_asc" ||
    rawSort === "title_asc" ||
    rawSort === "verified_desc"
      ? rawSort
      : undefined;

  const rawPage = Number(readStringParam(raw, "page") ?? "1");
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawLimit = Number(readStringParam(raw, "limit") ?? "12");
  const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 50 ? rawLimit : 12;

  return {
    q,
    type,
    year,
    fromYear: validRange.fromYear,
    toYear: validRange.toYear,
    facultyId,
    departmentId,
    authorId,
    researchArea,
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
  const parsed = parsePublicationDirectoryParams(resolved);
  const publicBaseUrl = getConfiguredPublicBaseUrl();
  const hasVariantParams = Boolean(
    parsed.q ||
      parsed.type ||
      parsed.year !== undefined ||
      parsed.fromYear !== undefined ||
      parsed.toYear !== undefined ||
      parsed.facultyId ||
      parsed.departmentId ||
      parsed.authorId ||
      parsed.researchArea ||
      (parsed.page && parsed.page > 1) ||
      parsed.sort
  );

  return {
    title: `Research Publications | ${site.name}`,
    description:
      "Explore verified research publications authored by university academic staff, including journal articles, conference papers, books, and other scholarly contributions.",
    ...(hasVariantParams ? { robots: { index: false, follow: true } } : {}),
    ...(publicBaseUrl ? { alternates: { canonical: `${publicBaseUrl}/publications` } } : {})
  };
}

export default async function PublicPublicationDirectoryPage({
  searchParams
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const resolved = await searchParams;
  const parsedParams = parsePublicationDirectoryParams(resolved);

  const [directoryResult, filtersResult] = await Promise.all([
    fetchServerPublicPublicationDirectory(parsedParams),
    fetchServerPublicPublicationFilters()
  ]);

  return (
    <PublicPublicationDirectory
      initialParams={parsedParams}
      initialData={directoryResult.ok ? directoryResult.data : null}
      initialFilters={filtersResult.ok ? filtersResult.data : null}
    />
  );
}
