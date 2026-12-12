import type { DashboardTrail } from "@/config/navigation.types";
import { routes } from "@/config/routes";

export interface PortalContext extends DashboardTrail {
  workspace: string;
  navigationLabel: string;
  profile?: string;
  settings: string;
}

export const portals = {
  staff: {
    workspace: "Staff workspace",
    navigationLabel: "Staff navigation",
    root: { href: routes.dashboard.overview, label: "Dashboard" },
    profile: routes.dashboard.profile,
    settings: routes.dashboard.settings,
    detailRoutes: [
      { pattern: routes.dashboard.addPublication, label: "Add publication" },
      { pattern: routes.dashboard.editPublication, label: "Edit publication" }
    ]
  },
  admin: {
    workspace: "Admin workspace",
    navigationLabel: "Administrator navigation",
    root: { href: routes.admin.overview, label: "Admin" },
    settings: routes.admin.settings,
    detailRoutes: [
      { pattern: routes.admin.addStaff, label: "Add staff" },
      { pattern: routes.admin.staffDetails, label: "Staff details" },
      { pattern: routes.admin.publicationReview, label: "Publication review" }
    ]
  }
} as const satisfies Record<"staff" | "admin", PortalContext>;
