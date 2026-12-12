import { BookOpenText } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";

export function AuthBrandPanel() {
  return (
    <aside aria-label="About ASPRAS" className="relative hidden min-w-0 items-center overflow-hidden bg-primary px-page-padding py-section-spacing text-primary-foreground lg:flex">
      <div aria-hidden="true" className="pointer-events-none absolute right-0 bottom-0 size-80 translate-1/3 rounded-full border border-primary-foreground/25" />
      <div aria-hidden="true" className="pointer-events-none absolute right-0 bottom-0 size-96 translate-1/3 rounded-full border border-primary-foreground/15" />
      <PageContainer width="form" padding="none" className="relative space-y-4">
        <span aria-hidden="true" className="grid size-14 place-items-center rounded-xl border border-primary-foreground/40">
          <BookOpenText className="size-7" />
        </span>
        <h2 className="wrap-anywhere text-heading-1 xl:text-display-md">Connecting academic expertise with research opportunities</h2>
        <p className="max-w-sm text-body-lg">Discover research, build academic connections and advance knowledge across the university.</p>
      </PageContainer>
    </aside>
  );
}
