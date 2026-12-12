import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const mergeClasses = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        "display-lg", "display-md",
        "heading-1", "heading-2", "heading-3", "heading-4", "heading-5", "heading-6",
        "body-lg", "body-md", "body-sm", "caption"
      ],
      spacing: [
        "page-padding", "section-spacing", "card-padding", "form-gap", "field-gap",
        "dashboard-gap", "container-padding", "dashboard-padding", "minimum-control-height",
        "comfortable-control-height", "sidebar-width", "sidebar-collapsed-width",
        "dashboard-header-height", "public-navbar-height"
      ],
      container: ["content", "reading", "auth"]
    }
  }
});

export function cn(...inputs: ClassValue[]) {
  return mergeClasses(clsx(inputs));
}
