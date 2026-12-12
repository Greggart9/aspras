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

export const PUBLIC_SEARCH_MAX_LENGTH = 200;

/**
 * Builds a safe, URL-encoded public directory destination for homepage discovery search.
 * Conventions shared with Phase 11 (/staff) and Phase 12 (/publications):
 * - q: text search query
 * - facultyId: Faculty UUID filter
 * - departmentId: Department UUID filter
 * - specialization: Declared area of specialization filter
 * - researchArea: ResearchArea UUID filter
 */
export function buildPublicSearchHref(mode: PublicSearchMode, rawQuery: string): string {
  const basePath = mode === "publications" ? "/publications" : "/staff";
  const trimmed = rawQuery.trim().slice(0, PUBLIC_SEARCH_MAX_LENGTH);
  if (!trimmed) {
    return basePath;
  }
  const params = new URLSearchParams({ q: trimmed });
  return `${basePath}?${params.toString()}`;
}

export function buildPublicStaffFilterHref(filters: {
  q?: string;
  facultyId?: string;
  departmentId?: string;
  specialization?: string;
  researchArea?: string;
}): string {
  const params = new URLSearchParams();
  const trimmedQuery = filters.q?.trim().slice(0, PUBLIC_SEARCH_MAX_LENGTH);
  if (trimmedQuery) params.set("q", trimmedQuery);
  if (filters.facultyId) params.set("facultyId", filters.facultyId);
  if (filters.departmentId) params.set("departmentId", filters.departmentId);
  const trimmedSpecialization = filters.specialization?.trim().slice(0, 100);
  if (trimmedSpecialization) params.set("specialization", trimmedSpecialization);
  if (filters.researchArea) params.set("researchArea", filters.researchArea);
  const qs = params.toString();
  return qs ? `/staff?${qs}` : "/staff";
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
