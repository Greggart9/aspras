import type { NavItem } from "@/config/navigation.types";
import { routes } from "@/config/routes";

export const publicNavigation = [
  { id: "home", label: "Home", href: routes.home, match: "exact" },
  { id: "staff", label: "Academic Staff", href: routes.staffDirectory, match: "nested" },
  {
    id: "publications",
    label: "Research Publications",
    href: routes.publicPublications,
    match: "nested"
  },
  { id: "about", label: "About", href: "/#about", match: "exact" }
] as const satisfies readonly NavItem[];

export const publicFooterExploreNavigation = [
  { id: "home", label: "Home", href: routes.home },
  { id: "staff", label: "Academic Staff", href: routes.staffDirectory },
  { id: "publications", label: "Research Publications", href: routes.publicPublications }
] as const;

export const publicPlatformNavigation = [
  { href: "/#about", label: "About ASPRAS" },
  { href: routes.login, label: "Sign in" }
] as const;
