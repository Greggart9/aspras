import type { ReactNode } from "react";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { mainContentId, SkipNavigation } from "@/components/layout/skip-navigation";

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipNavigation />
      <PublicNavbar />
      <main id={mainContentId} tabIndex={-1} className="min-w-0 flex-1 -outline-offset-2">
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
