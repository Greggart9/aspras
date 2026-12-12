"use client";

import { useId, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Navigation } from "@/components/layout/navigation";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { DashboardNavItem } from "@/config/navigation.types";
import type { PortalContext } from "@/config/roles";
import { cn } from "@/lib/utils";

interface DashboardSidebarProps {
  navigation: readonly DashboardNavItem[];
  portal: PortalContext;
  defaultCollapsed?: boolean;
  pathnameOverride?: string;
}

export function DashboardSidebar({
  navigation, portal, defaultCollapsed = false, pathnameOverride
}: DashboardSidebarProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const navigationId = useId();
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside
      aria-label={portal.workspace}
      data-collapsed={collapsed}
      className={cn(
        "sticky top-0 hidden h-dvh min-w-0 flex-col gap-5 self-start overflow-y-auto border-r border-sidebar-border bg-sidebar px-3 py-4 text-sidebar-foreground lg:flex motion-safe:transition-[width] motion-safe:duration-normal ease-standard",
        collapsed ? "w-sidebar-collapsed-width" : "w-sidebar-width"
      )}
    >
      <TooltipProvider>
        <div className={cn("flex min-w-0 items-center gap-2", collapsed ? "flex-col" : "justify-between")}>
          <div className={cn("flex min-w-0 flex-col gap-2", collapsed && "items-center")}>
            <Logo mark compact={collapsed} size="lg" />
            {!collapsed && <p className="px-1 text-body-sm text-sidebar-muted">{portal.workspace}</p>}
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost" size="icon"
                aria-label={toggleLabel} aria-controls={navigationId} aria-expanded={!collapsed}
                onClick={() => setCollapsed((previous) => !previous)}
              >
                <ToggleIcon aria-hidden="true" className="size-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">{toggleLabel}</TooltipContent>
          </Tooltip>
        </div>
        <Navigation
          id={navigationId}
          items={navigation} label={portal.navigationLabel}
          variant="sidebar" orientation="vertical" className="flex-1"
          collapsed={collapsed} pathnameOverride={pathnameOverride}
        />
      </TooltipProvider>
    </aside>
  );
}
