import Link from "@/components/motion/curtain-link";
import { DashboardBreadcrumbs } from "@/components/layout/dashboard-breadcrumbs";
import { DashboardUserMenu, type DashboardUser } from "@/components/layout/dashboard-user-menu";
import { MobileNavigation } from "@/components/layout/mobile-navigation";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";
import type { DashboardNavItem } from "@/config/navigation.types";
import type { PortalContext } from "@/config/roles";
import { routes } from "@/config/routes";

interface DashboardHeaderProps {
  navigation: readonly DashboardNavItem[];
  portal: PortalContext;
  user?: DashboardUser;
  onSignOut?: () => void;
  currentBreadcrumb?: string;
  pathnameOverride?: string;
}

export function DashboardHeader({
  navigation, portal, user, onSignOut, currentBreadcrumb, pathnameOverride
}: DashboardHeaderProps) {
  return (
    <header className="flex min-h-dashboard-header-height min-w-0 items-center justify-between gap-2 border-b border-border bg-surface-raised px-dashboard-padding py-2">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <MobileNavigation
          items={navigation} label={portal.navigationLabel} title={portal.workspace}
          description="Go to a different section of your workspace."
          variant="sidebar" pathnameOverride={pathnameOverride} className="shrink-0 lg:hidden"
        />
        <DashboardBreadcrumbs
          navigation={navigation} trail={portal} currentLabel={currentBreadcrumb} pathnameOverride={pathnameOverride}
        />
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <ThemeToggle />
        <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
          <Link href={routes.home}>Public site</Link>
        </Button>
        {user && <DashboardUserMenu user={user} portal={portal} onSignOut={onSignOut} />}
      </div>
    </header>
  );
}
