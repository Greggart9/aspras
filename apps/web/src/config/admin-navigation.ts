import type { DashboardNavItem } from "@/config/navigation.types";
import { routes } from "@/config/routes";

export const adminNavigation = [
  { id: "overview", label: "Overview", href: routes.admin.overview, match: "exact", icon: "overview" },
  { id: "staff", label: "Academic Staff", href: routes.admin.staff, match: "nested", icon: "people" },
  {
    id: "departments",
    label: "Faculties & Departments",
    href: routes.admin.departments,
    match: "nested",
    icon: "departments"
  },
  {
    id: "publications",
    label: "Research Publications",
    href: routes.admin.publications,
    match: "nested",
    icon: "publications"
  },
  {
    id: "analytics",
    label: "Research Analytics",
    href: routes.admin.analytics,
    match: "nested",
    icon: "analytics"
  },
  {
    id: "settings",
    label: "Settings",
    href: routes.admin.settings,
    match: "nested",
    icon: "settings",
    section: "footer"
  }
] as const satisfies readonly DashboardNavItem[];
