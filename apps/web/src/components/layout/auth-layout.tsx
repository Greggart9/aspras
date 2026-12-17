import type { ReactNode } from "react";
import { AuthBrandPanel } from "@/components/layout/auth-brand-panel";
import { PageContainer } from "@/components/layout/page-container";
import { mainContentId, SkipNavigation } from "@/components/layout/skip-navigation";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <SkipNavigation />
      <main id={mainContentId} tabIndex={-1} className="relative flex min-w-0 flex-col justify-center px-page-padding py-section-spacing -outline-offset-2">
        <PageContainer width="form" padding="none" spacing="section">
          <div className="flex items-center justify-between gap-4">
            <Logo mark size="lg" />
            <ThemeToggle />
          </div>
          {children}
        </PageContainer>
      </main>
      <AuthBrandPanel />
    </div>
  );
}
