import type { PublicPublicationCardData } from "@/features/home/types";
import type { PublicationType } from "@/features/publications/constants";

export type PublicPublicationSortOption =
  | "relevance"
  | "year_desc"
  | "year_asc"
  | "title_asc"
  | "verified_desc";

export interface PublicPublicationDirectoryParams {
  q?: string;
  type?: PublicationType;
  year?: number;
  fromYear?: number;
  toYear?: number;
  facultyId?: string;
  departmentId?: string;
  authorId?: string;
  researchArea?: string;
  sort?: PublicPublicationSortOption;
  page?: number;
  limit?: number;
}

export interface PublicPublicationDirectoryMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  sort: PublicPublicationSortOption;
}

export interface PublicPublicationActiveAuthor {
  id: string;
  displayName: string;
  academicRank: string;
}

export interface PublicPublicationDirectoryResponse {
  items: PublicPublicationCardData[];
  meta: PublicPublicationDirectoryMeta;
  totalVerifiedPublications: number;
  activeAuthor: PublicPublicationActiveAuthor | null;
}

export interface PublicPublicationFilterDepartmentOption {
  id: string;
  name: string;
  code: string;
  facultyId: string;
  verifiedPublicationCount: number;
}

export interface PublicPublicationFilterFacultyOption {
  id: string;
  name: string;
  code: string;
  verifiedPublicationCount: number;
  departments: PublicPublicationFilterDepartmentOption[];
}

export interface PublicPublicationFilterOptions {
  countScope: "overall_verified_publications";
  types: Array<{ type: PublicationType; verifiedPublicationCount: number }>;
  years: Array<{ year: number; verifiedPublicationCount: number }>;
  faculties: PublicPublicationFilterFacultyOption[];
  researchAreas: Array<{
    id: string;
    name: string;
    slug: string;
    verifiedPublicationCount: number;
  }>;
}

export interface PublicPublicationDetailAuthor {
  displayName: string;
  kind: "INTERNAL" | "EXTERNAL";
  position: number;
  isCorresponding: boolean;
  affiliation: string | null;
  publicProfileId: string | null;
  academicRank: string | null;
  department: {
    id: string;
    name: string;
    code: string;
  } | null;
  faculty: {
    id: string;
    name: string;
    code: string;
  } | null;
  photoUrl: string | null;
}

export interface PublicPublicationDetail {
  id: string;
  title: string;
  abstract: string | null;
  publicationType: PublicationType;
  publicationYear: number | null;
  venue: string | null;
  doi: string | null;
  doiUrl: string | null;
  publicationUrl: string | null;
  keywords: string[];
  extractedKeywords?: string[];
  researchAreas: Array<{
    id: string;
    name: string;
    slug: string;
    source?: "MANUAL" | "MODEL";
  }>;
  verifiedAt: string | null;
  authors: PublicPublicationDetailAuthor[];
  relatedPublications: PublicPublicationCardData[];
}
