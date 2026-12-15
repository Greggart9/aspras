"use client";

import Link from "@/components/motion/curtain-link";
import { usePathname } from "next/navigation";
import { BookOpen, Building2, ChartNoAxesCombined, LayoutDashboard, Settings, UserRound, UsersRound } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { findActiveNavigation } from "@/config/navigation";
import type { DashboardNavItem, NavIcon, NavItem } from "@/config/navigation.types";
import { cn } from "@/lib/utils";

const icons = {
  overview: LayoutDashboard,
  profile: UserRound,
  publications: BookOpen,
  people: UsersRound,
  analytics: ChartNoAxesCombined,
  settings: Settings,
  departments: Building2
} satisfies Record<NavIcon, typeof LayoutDashboard>;

type Item = NavItem | DashboardNavItem;

interface NavigationProps {
  items: readonly Item[];
  label: string;
  id?: string;
  variant?: "public" | "sidebar";
  orientation?: "horizontal" | "vertical";
  collapsed?: boolean;
  pathnameOverride?: string;
  onNavigate?: () => void;
  className?: string;
}

export function Navigation({
  items, label, id, variant = "public", orientation = "horizontal", collapsed = false,
  pathnameOverride, onNavigate, className
}: NavigationProps) {
  const pathname = usePathname();
  const active = findActiveNavigation(items, pathnameOverride ?? pathname);
  const isSidebar = variant === "sidebar";
  const isVertical = orientation === "vertical";
  const primary = items.filter((item) => !("section" in item) || item.section !== "footer");
  const footer = items.filter((item) => "section" in item && item.section === "footer");

  const isPublicHorizontal = !isSidebar && !isVertical;

  function renderItem(item: Item) {
    const isActive = item.id === active?.item.id;
    const Icon = "icon" in item ? icons[item.icon] : undefined;
    const link = isPublicHorizontal ? (
      <Link
        href={item.href}
        onClick={(event) => {
          if (!event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
            onNavigate?.();
          }
        }}
        aria-current={isActive ? active.current : undefined}
        className={cn(
          "inline-flex items-center rounded-xs py-1 text-body-md no-underline transition-colors duration-fast focus-visible:outline-offset-4",
          isActive
            ? "font-semibold text-primary hover:text-primary"
            : "font-normal text-muted-foreground hover:font-medium hover:text-primary"
        )}
      >
        <span className="inline-flex flex-col items-center">
          <span aria-hidden="true" className="invisible h-0 overflow-hidden font-semibold select-none">
            {item.label}
          </span>
          <span>{item.label}</span>
        </span>
      </Link>
    ) : (
      <Link
        href={item.href}
        onClick={(event) => {
          if (!event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
            onNavigate?.();
          }
        }}
        aria-current={isActive ? active.current : undefined}
        className={cn(
          "inline-flex min-h-10 min-w-0 items-center gap-3 rounded-md px-3 py-2 text-body-md no-underline transition-surface duration-fast",
          isVertical && "w-full",
          collapsed && "w-comfortable-control-height justify-center px-0",
          isSidebar
            ? isActive
              ? "bg-sidebar-active font-medium text-sidebar-active-foreground"
              : "text-sidebar-foreground hover:bg-sidebar-hover active:bg-sidebar-accent active:text-sidebar-accent-foreground"
            : isActive
              ? "font-semibold text-primary"
              : "text-muted-foreground hover:text-primary",
          isActive && collapsed && "ring-1 ring-inset ring-sidebar-active-foreground/70"
        )}
      >
        {Icon && <Icon aria-hidden="true" className="size-4.5 shrink-0" />}
        <span className={collapsed ? "sr-only" : "min-w-0 wrap-anywhere"}>{item.label}</span>
      </Link>
    );

    return (
      <li key={item.id} className={cn("min-w-0", collapsed && "flex justify-center")}>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
          </Tooltip>
        ) : link}
      </li>
    );
  }

  return (
    <nav
      id={id}
      aria-label={label}
      className={cn(
        "flex min-w-0 flex-col gap-3",
        isSidebar && "[--focus-ring-color:var(--sidebar-ring)]",
        className
      )}
    >
      <ul
        className={cn(
          "flex",
          isVertical ? "flex-col gap-1" : isPublicHorizontal ? "flex-wrap items-center gap-7" : "flex-wrap items-center gap-2"
        )}
      >
        {primary.map(renderItem)}
      </ul>
      {footer.length > 0 && (
        <ul className="mt-auto space-y-1 border-t border-sidebar-border pt-3">{footer.map(renderItem)}</ul>
      )}
    </nav>
  );
}
