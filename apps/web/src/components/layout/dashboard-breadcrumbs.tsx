"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator
} from "@/components/ui/breadcrumb";
import { getDashboardBreadcrumbs } from "@/config/navigation";
import type { DashboardTrail, NavItem } from "@/config/navigation.types";

interface DashboardBreadcrumbsProps {
  navigation: readonly NavItem[];
  trail: DashboardTrail;
  currentLabel?: string;
  pathnameOverride?: string;
}

export function DashboardBreadcrumbs({ navigation, trail, currentLabel, pathnameOverride }: DashboardBreadcrumbsProps) {
  const pathname = usePathname();
  const items = getDashboardBreadcrumbs(trail, navigation, pathnameOverride ?? pathname, currentLabel);

  return (
    <Breadcrumb className="min-w-0" aria-label="Breadcrumb">
      <BreadcrumbList>
        {items.map(({ label, href }, index) => (
          <Fragment key={href ?? "current"}>
            {index > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              {href ? (
                <BreadcrumbLink asChild className="inline-flex min-h-6 items-center">
                  <Link href={href}>{label}</Link>
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage>{label}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
