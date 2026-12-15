"use client";

import Link from "@/components/motion/curtain-link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { Navigation } from "@/components/layout/navigation";
import { PublicAuthAction } from "@/components/layout/public-auth-action";
import { mainContentId } from "@/components/layout/skip-navigation";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { DashboardNavItem, NavItem } from "@/config/navigation.types";

interface MobileNavigationProps {
  items: readonly (NavItem | DashboardNavItem)[];
  label: string;
  title: string;
  description: string;
  variant?: "public" | "sidebar";
  action?: { label: string; href: string };
  authAction?: boolean;
  footerSlot?: ReactNode;
  pathnameOverride?: string;
  className?: string;
}

export function MobileNavigation({
  items, label, title, description, variant = "public", action, authAction = false, footerSlot, pathnameOverride, className
}: MobileNavigationProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function closeWhenHidden() {
      if (trigger.current?.getClientRects().length === 0) setOpen(false);
    }
    window.addEventListener("resize", closeWhenHidden);
    return () => window.removeEventListener("resize", closeWhenHidden);
  }, [open]);

  function close() {
    setOpen(false);
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button ref={trigger} variant="outline" size="icon" className={className} aria-label={"Open " + label.toLowerCase()}>
          <Menu aria-hidden="true" className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side={variant === "sidebar" ? "left" : "right"}
        onCloseAutoFocus={(event) => {
          if (trigger.current?.getClientRects().length) return;
          event.preventDefault();
          document.getElementById(mainContentId)?.focus({ preventScroll: true });
        }}
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <Navigation
          items={items} label={label} variant={variant} orientation="vertical"
          pathnameOverride={pathnameOverride} onNavigate={close}
        />
        {authAction && <PublicAuthAction className="justify-self-start" onNavigate={close} />}
        {!authAction && action && (
          <Button asChild className="justify-self-start">
            <Link
              href={action.href}
              onClick={(event) => {
                if (!event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
                  close();
                }
              }}
            >
              {action.label}
            </Link>
          </Button>
        )}
        {footerSlot}
      </SheetContent>
    </Sheet>
  );
}
