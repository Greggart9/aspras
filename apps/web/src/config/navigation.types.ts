export interface NavItem {
  id: string;
  label: string;
  href: string;
  match: "exact" | "nested";
}

export type NavIcon = "overview" | "profile" | "publications" | "people" | "analytics" | "settings" | "departments";

export interface DashboardNavItem extends NavItem {
  icon: NavIcon;
  section?: "footer";
}

export interface DashboardTrail {
  root: { href: string; label: string };
  detailRoutes: readonly { pattern: string; label: string }[];
}
