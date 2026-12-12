import type { DashboardTrail, NavItem } from "@/config/navigation.types";

interface ActiveNavigationItem<T> {
  item: T;
  current: "page" | "location";
}

export function findActiveNavigation<T extends NavItem>(
  items: readonly T[],
  pathname: string
): ActiveNavigationItem<T> | undefined {
  const path = pathname.replace(/\/+$/, "") || "/";
  let active: ActiveNavigationItem<T> | undefined;

  for (const item of items) {
    if (path === item.href) return { item, current: "page" };
    if (
      item.match === "nested" &&
      path.startsWith(item.href + "/") &&
      (!active || item.href.length > active.item.href.length)
    ) {
      active = { item, current: "location" };
    }
  }

  return active;
}

export type PublicSearchMode = "staff" | "publications";
export type PublicStaffSearchMode = "standard" | "intelligent";

export const PUBLIC_SEARCH_MAX_LENGTH = 150;
export const PUBLIC_STAFF_SEARCH_MAX_LENGTH = 300;

/**
 * Builds a safe, URL-encoded public directory destination for homepage and directory discovery.
 * Conventions shared with Phase 11 (/staff), Phase 12 (/publications), and Phase 15 (intelligent staff search):
 * - q: text search query
 * - mode: standard | intelligent (staff directory; standard omitted for clean URLs)
 * - facultyId: Faculty UUID filter
 * - departmentId: Department UUID filter
 * - rank: Official academic rank filter
 * - specialization: Declared area of specialization filter
 * - researchArea: ResearchArea UUID filter (declared manual research interest)
 * - publicationResearchAreaId: ResearchArea UUID filter (confirmed publication-derived area)
 * - sort: relevance | name_asc | name_desc
 * - page: positive integer page number
 */
export function buildPublicSearchHref(mode: PublicSearchMode, rawQuery: string): string {
  const basePath = mode === "publications" ? "/publications" : "/staff";
  const maxLen = mode === "staff" ? PUBLIC_STAFF_SEARCH_MAX_LENGTH : PUBLIC_SEARCH_MAX_LENGTH;
  const trimmed = rawQuery.trim().replace(/\s+/g, " ").slice(0, maxLen);
  if (!trimmed) {
    return basePath;
  }
  const params = new URLSearchParams({ q: trimmed });
  return `${basePath}?${params.toString()}`;
}

export function buildPublicStaffFilterHref(filters: {
  q?: string;
  mode?: PublicStaffSearchMode;
  facultyId?: string;
  departmentId?: string;
  rank?: string;
  specialization?: string;
  researchArea?: string;
  publicationResearchAreaId?: string;
  sort?: string;
  page?: number;
}): string {
  const params = new URLSearchParams();
  const trimmedQuery = filters.q
    ?.trim()
    .replace(/\s+/g, " ")
    .slice(0, PUBLIC_STAFF_SEARCH_MAX_LENGTH);
  if (trimmedQuery) params.set("q", trimmedQuery);
  if (filters.mode === "intelligent") params.set("mode", "intelligent");
  if (filters.facultyId) params.set("facultyId", filters.facultyId);
  if (filters.departmentId) params.set("departmentId", filters.departmentId);
  if (filters.rank) params.set("rank", filters.rank);
  const trimmedSpecialization = filters.specialization?.trim().replace(/\s+/g, " ").slice(0, 100);
  if (trimmedSpecialization) params.set("specialization", trimmedSpecialization);
  if (filters.researchArea) params.set("researchArea", filters.researchArea);
  if (filters.publicationResearchAreaId) {
    params.set("publicationResearchAreaId", filters.publicationResearchAreaId);
  }
  if (filters.sort && (trimmedQuery || filters.sort !== "name_asc")) {
    if (!(trimmedQuery && filters.sort === "relevance")) {
      params.set("sort", filters.sort);
    }
  }
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  const qs = params.toString();
  return qs ? `/staff?${qs}` : "/staff";
}

export function buildPublicPublicationFilterHref(filters: {
  q?: string;
  type?: string;
  year?: number;
  fromYear?: number;
  toYear?: number;
  facultyId?: string;
  departmentId?: string;
  authorId?: string;
  researchArea?: string;
  sort?: string;
  page?: number;
}): string {
  const params = new URLSearchParams();
  const trimmedQuery = filters.q?.trim().replace(/\s+/g, " ").slice(0, PUBLIC_SEARCH_MAX_LENGTH);
  if (trimmedQuery) params.set("q", trimmedQuery);
  if (filters.type) params.set("type", filters.type);
  if (filters.year !== undefined) {
    params.set("year", String(filters.year));
  } else {
    if (filters.fromYear !== undefined) params.set("fromYear", String(filters.fromYear));
    if (filters.toYear !== undefined) params.set("toYear", String(filters.toYear));
  }
  if (filters.facultyId) params.set("facultyId", filters.facultyId);
  if (filters.departmentId) params.set("departmentId", filters.departmentId);
  if (filters.authorId) params.set("authorId", filters.authorId);
  if (filters.researchArea) params.set("researchArea", filters.researchArea);
  if (filters.sort) {
    const defaultSort = trimmedQuery ? "relevance" : "year_desc";
    if (filters.sort !== defaultSort) {
      params.set("sort", filters.sort);
    }
  }
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  const qs = params.toString();
  return qs ? `/publications?${qs}` : "/publications";
}

export type CollaboratorCategoryParam =
  | "all"
  | "new"
  | "previous_coauthors"
  | "cross_department"
  | "cross_faculty";

export function buildCollaboratorFilterHref(filters: {
  category?: CollaboratorCategoryParam;
  facultyId?: string;
  departmentId?: string;
  rank?: string;
  specialization?: string;
  researchArea?: string;
  publicationResearchAreaId?: string;
  page?: number;
}): string {
  const params = new URLSearchParams();
  if (filters.category && filters.category !== "all") {
    params.set("category", filters.category);
  }
  if (filters.facultyId) params.set("facultyId", filters.facultyId);
  if (filters.departmentId) params.set("departmentId", filters.departmentId);
  if (filters.rank) params.set("rank", filters.rank);
  const trimmedSpec = filters.specialization?.trim().replace(/\s+/g, " ").slice(0, 100);
  if (trimmedSpec) params.set("specialization", trimmedSpec);
  if (filters.researchArea) params.set("researchArea", filters.researchArea);
  if (filters.publicationResearchAreaId) {
    params.set("publicationResearchAreaId", filters.publicationResearchAreaId);
  }
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  const qs = params.toString();
  return qs ? `/dashboard/collaborators?${qs}` : "/dashboard/collaborators";
}

export interface DashboardCrumb {
  label: string;
  href?: string;
}

export function getDashboardBreadcrumbs(
  trail: DashboardTrail,
  navigation: readonly NavItem[],
  pathname: string,
  currentLabel?: string
): DashboardCrumb[] {
  const active = findActiveNavigation(navigation, pathname);
  if (!active || active.item.href === trail.root.href) {
    return [{ label: currentLabel ?? trail.root.label }];
  }

  const parent = { label: active.item.label, href: active.item.href };
  const segments = pathname.split("/").filter(Boolean);
  const detail = trail.detailRoutes.find(({ pattern }) => {
    const parts = pattern.split("/").filter(Boolean);
    return (
      parts.length === segments.length &&
      parts.every((part, index) => part === segments[index] || part === "[id]")
    );
  });

  if (active.current === "location" && (detail || currentLabel)) {
    return [trail.root, parent, { label: currentLabel ?? detail?.label ?? parent.label }];
  }
  return [trail.root, { label: currentLabel ?? parent.label }];
}
