import { MobileNavigation } from "@/components/layout/mobile-navigation";
import { Navigation } from "@/components/layout/navigation";
import { PageContainer } from "@/components/layout/page-container";
import { PublicAuthAction } from "@/components/layout/public-auth-action";
import { Logo } from "@/components/shared/logo";
import { publicNavigation } from "@/config/public-navigation";

export function PublicNavbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95 backdrop-blur-xs">
      <PageContainer className="flex min-h-public-navbar-height items-center justify-between gap-4 py-2 md:grid md:grid-cols-[1fr_auto_1fr]">
        <Logo mark size="default" className="justify-self-start" />
        <Navigation items={publicNavigation} label="Public navigation" className="hidden md:flex" />
        <PublicAuthAction className="hidden justify-self-end md:inline-flex" />
        <MobileNavigation
          items={publicNavigation} label="Public navigation" title="Explore ASPRAS"
          description="Find academic staff and research publications." authAction className="md:hidden"
        />
      </PageContainer>
    </header>
  );
}
