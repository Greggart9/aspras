import type { PublicationType } from "@/features/publications/constants";

export interface PublicStatistics {
  discoverableResearchers: number;
  verifiedPublications: number;
  activeFaculties: number;
  activeDepartments: number;
}

export interface PublicResearchArea {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  discoverableResearcherCount: number;
}

export interface PublicResearcherCardData {
  id: string;
  displayName: string;
  academicTitle: string | null;
  academicRank: string;
  department: {
    id: string;
    name: string;
    code: string;
  };
  faculty: {
    id: string;
    name: string;
    code: string;
  };
  photoUrl: string | null;
  researchInterests: Array<{
    id: string;
    name: string;
    slug: string;
  }>;
  additionalInterestCount: number;
  verifiedPublicationCount: number;
}

export interface PublicPublicationAuthor {
  displayName: string;
  kind: "INTERNAL" | "EXTERNAL";
  position: number;
  publicProfileId: string | null;
}

export interface PublicPublicationCardData {
  id: string;
  title: string;
  publicationType: PublicationType;
  publicationYear: number | null;
  venue: string | null;
  abstractExcerpt: string | null;
  keywords: string[];
  verifiedAt: string | null;
  authors: PublicPublicationAuthor[];
}

export interface PublicFacultyCardData {
  id: string;
  name: string;
  code: string;
  description: string | null;
  activeDepartmentCount: number;
  discoverableResearcherCount: number;
}

export interface PublicHomepageData {
  statistics: PublicStatistics;
  researchAreas: PublicResearchArea[];
  featuredResearchers: PublicResearcherCardData[];
  recentPublications: PublicPublicationCardData[];
  faculties: PublicFacultyCardData[];
}
