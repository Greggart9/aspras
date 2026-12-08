"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Navigation } from "./navigation";
import type { NavItem } from "@/config/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface DashboardLayoutProps {
  children: ReactNode;
  navigation: NavItem[];
  role: string;
}

export function DashboardLayout({ children, navigation, role }: DashboardLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background md:grid md:grid-cols-[var(--sidebar-width)_1fr]">
      <aside className="hidden border-r border-sidebar-border bg-sidebar p-4 text-sidebar-foreground md:flex md:flex-col">
        <div className="mb-6 flex items-center justify-between gap-2">
          <Link href="/" className="font-semibold text-primary">
            ASPRAS
          </Link>
          <Badge variant="secondary">{role}</Badge>
        </div>
        <Navigation items={navigation} orientation="vertical" />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="flex h-(--header-height) items-center justify-between border-b border-border bg-background px-4 md:px-8">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              className="md:hidden"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
            </Button>
            <Link href="/" className="font-semibold text-primary md:hidden">
              ASPRAS
            </Link>
            <span className="text-sm text-muted-foreground">{role} portal · scaffold</span>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/">Public site</Link>
            </Button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="border-b border-sidebar-border bg-sidebar p-4 md:hidden">
            <Navigation
              items={navigation}
              orientation="vertical"
              onNavigate={() => setMobileMenuOpen(false)}
            />
          </div>
        )}

        <main className="mx-auto w-full max-w-(--content-width) flex-1 p-6 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
