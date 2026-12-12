import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const widths = {
  default: "max-w-content",
  full: "",
  form: "max-w-auth",
  reading: "max-w-reading"
} as const;

const paddings = {
  page: "px-page-padding",
  dashboard: "px-dashboard-padding",
  none: ""
} as const;

export type PageContainerProps = ComponentProps<"div"> & {
  as?: "div" | "main" | "section";
  width?: keyof typeof widths;
  padding?: keyof typeof paddings;
  spacing?: "section" | "dashboard" | "none";
};

export function PageContainer({
  as: Element = "div", width = "default", padding = "page", spacing = "none", className, ...props
}: PageContainerProps) {
  return (
    <Element
      className={cn(
        "mx-auto w-full min-w-0", widths[width], paddings[padding],
        spacing === "section" && "space-y-section-spacing",
        spacing === "dashboard" && "space-y-dashboard-gap", className
      )}
      {...props}
    />
  );
}
