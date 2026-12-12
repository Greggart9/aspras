import type { DashboardNavItem } from "@/config/navigation.types";
import { routes } from "@/config/routes";

export const staffNavigation = [
  { id: "overview", label: "Overview", href: routes.dashboard.overview, match: "exact", icon: "overview" },
  { id: "profile", label: "My profile", href: routes.dashboard.profile, match: "nested", icon: "profile" },
  { id: "publications", label: "Publications", href: routes.dashboard.publications, match: "nested", icon: "publications" },
  { id: "collaborators", label: "Collaborators", href: routes.dashboard.collaborators, match: "nested", icon: "people" },
  { id: "analytics", label: "Analytics", href: routes.dashboard.analytics, match: "nested", icon: "analytics" },
  { id: "settings", label: "Settings", href: routes.dashboard.settings, match: "nested", icon: "settings", section: "footer" }
] as const satisfies readonly DashboardNavItem[];
