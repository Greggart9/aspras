import type { DashboardNavItem } from "@/config/navigation.types";
import { routes } from "@/config/routes";

export const adminNavigation = [
  { id: "overview", label: "Overview", href: routes.admin.overview, match: "exact", icon: "overview" },
  { id: "staff", label: "Academic staff", href: routes.admin.staff, match: "nested", icon: "people" },
  { id: "departments", label: "Departments", href: routes.admin.departments, match: "nested", icon: "departments" },
  { id: "publications", label: "Publications", href: routes.admin.publications, match: "nested", icon: "publications" },
  { id: "analytics", label: "Analytics", href: routes.admin.analytics, match: "nested", icon: "analytics" },
  { id: "settings", label: "Settings", href: routes.admin.settings, match: "nested", icon: "settings", section: "footer" }
] as const satisfies readonly DashboardNavItem[];
