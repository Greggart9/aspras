import Link from "@/components/motion/curtain-link";
import { PageContainer } from "@/components/layout/page-container";
import { Logo } from "@/components/shared/logo";
import {
  publicFooterExploreNavigation,
  publicPlatformNavigation
} from "@/config/public-navigation";
import { site } from "@/config/site";

export function PublicFooter() {
  return (
    <footer className="border-t border-border/80 bg-surface/60 text-muted-foreground">
      <PageContainer className="grid gap-8 py-10">
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-[2fr_1fr_1fr]">
          <div className="col-span-2 space-y-2.5 md:col-span-1">
            <Logo mark size="default" />
            <p className="max-w-sm text-body-sm leading-relaxed text-muted-foreground">{site.summary}</p>
            {site.institutionName && (
              <p className="text-body-sm font-medium text-foreground">{site.institutionName}</p>
            )}
          </div>
          <nav aria-label="Explore">
            <h2 className="text-body-sm font-semibold text-foreground">Explore</h2>
            <ul className="mt-2.5 space-y-1.5">
              {publicFooterExploreNavigation.map(({ id, label, href }) => (
                <li key={id}>
                  <Link
                    className="inline-flex min-h-7 items-center rounded-xs text-body-sm font-normal text-muted-foreground no-underline transition-colors duration-fast hover:text-foreground focus-visible:outline-offset-4"
                    href={href}
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Platform">
            <h2 className="text-body-sm font-semibold text-foreground">Platform</h2>
            <ul className="mt-2.5 space-y-1.5">
              {publicPlatformNavigation.map(({ label, href }) => (
                <li key={href}>
                  <Link
                    className="inline-flex min-h-7 items-center rounded-xs text-body-sm font-normal text-muted-foreground no-underline transition-colors duration-fast hover:text-foreground focus-visible:outline-offset-4"
                    href={href}
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-5 text-caption text-muted-foreground">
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
