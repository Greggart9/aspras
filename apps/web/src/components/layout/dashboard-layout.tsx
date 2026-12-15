import type { ReactNode } from "react";
import { DashboardHeader } from "@/components/layout/dashboard-header";
import { DashboardSidebar } from "@/components/layout/dashboard-sidebar";
import type { DashboardUser } from "@/components/layout/dashboard-user-menu";
import { PageContainer, type PageContainerProps } from "@/components/layout/page-container";
import { mainContentId, SkipNavigation } from "@/components/layout/skip-navigation";
import { DashboardContentTransition } from "@/components/motion/page-reveal";
import type { DashboardNavItem } from "@/config/navigation.types";
import type { PortalContext } from "@/config/roles";

interface DashboardLayoutProps {
  children: ReactNode;
  navigation: readonly DashboardNavItem[];
  portal: PortalContext;
  user?: DashboardUser;
  onSignOut?: () => void;
  currentBreadcrumb?: string;
  contentWidth?: PageContainerProps["width"];
  defaultCollapsed?: boolean;
  pathnameOverride?: string;
}

export function DashboardLayout({
  children, navigation, portal, user, onSignOut, currentBreadcrumb,
  contentWidth = "default", defaultCollapsed, pathnameOverride
}: DashboardLayoutProps) {
  return (
    <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[auto_minmax(0,1fr)]">
      <SkipNavigation />
      <DashboardSidebar
        navigation={navigation} portal={portal}
        defaultCollapsed={defaultCollapsed} pathnameOverride={pathnameOverride}
      />
      <div className="min-w-0">
        <DashboardHeader
          navigation={navigation} portal={portal} user={user} onSignOut={onSignOut}
          currentBreadcrumb={currentBreadcrumb} pathnameOverride={pathnameOverride}
        />
        <main id={mainContentId} tabIndex={-1} className="min-w-0 -outline-offset-2">
          <PageContainer width={contentWidth} padding="dashboard" spacing="dashboard" className="py-dashboard-padding">
            <DashboardContentTransition>{children}</DashboardContentTransition>
          </PageContainer>
        </main>
      </div>
    </div>
  );
}
