import type { ComponentProps } from "react";
import Link from "@/components/motion/curtain-link";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { routes } from "@/config/routes";
import { site } from "@/config/site";

const logoVariants = cva("whitespace-nowrap font-serif font-medium tracking-tight no-underline", {
  variants: { size: { sm: "text-body-md", default: "text-heading-5", lg: "text-heading-3" } },
  defaultVariants: { size: "default" }
});

type LogoProps = Omit<ComponentProps<typeof Link>, "children" | "href"> & VariantProps<typeof logoVariants> & {
  href?: ComponentProps<typeof Link>["href"];
  compact?: boolean;
  mark?: boolean;
};

export function Logo({
  className, size, href = routes.home, compact = false, mark = false, "aria-label": ariaLabel, ...props
}: LogoProps) {
  return (
    <Link
      {...props} href={href} aria-label={ariaLabel ?? (compact ? site.name : undefined)}
      className={cn(logoVariants({ size }), (mark || compact) && "inline-flex items-center gap-2", className)}
    >
      {(mark || compact) && (
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md bg-primary font-serif text-heading-6 font-medium text-primary-foreground">
          A
        </span>
      )}
      {!compact && site.name}
    </Link>
  );
}
