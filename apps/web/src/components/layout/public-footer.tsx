import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { Logo } from "@/components/shared/logo";
import {
  publicFooterExploreNavigation,
  publicPlatformNavigation
} from "@/config/public-navigation";
import { site } from "@/config/site";

export function PublicFooter() {
  return (
    <footer className="border-t border-border bg-surface text-muted-foreground">
      <PageContainer className="grid gap-section-spacing py-section-spacing">
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-[2fr_1fr_1fr]">
          <div className="col-span-2 space-y-3 md:col-span-1">
            <Logo mark size="lg" />
            <p className="max-w-sm text-body-md">{site.summary}</p>
            {site.institutionName && (
              <p className="text-body-sm font-medium text-foreground">{site.institutionName}</p>
            )}
          </div>
          <nav aria-label="Explore">
            <h2 className="text-heading-6 text-foreground">Explore</h2>
            <ul className="mt-1">
              {publicFooterExploreNavigation.map(({ id, label, href }) => (
                <li key={id}>
                  <Link
                    className="inline-flex min-h-8 items-center text-body-sm hover:text-foreground"
                    href={href}
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Platform">
            <h2 className="text-heading-6 text-foreground">Platform</h2>
            <ul className="mt-1">
              {publicPlatformNavigation.map(({ label, href }) => (
                <li key={href}>
                  <Link
                    className="inline-flex min-h-8 items-center text-body-sm hover:text-foreground"
                    href={href}
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-body-sm">
          <p>
            © {new Date().getUTCFullYear()} {site.name}
            {site.institutionName ? ` · ${site.institutionName}` : ""}
          </p>
          <p>{site.fullName}</p>
        </div>
      </PageContainer>
    </footer>
  );
}
