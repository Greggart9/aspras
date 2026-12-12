export const mainContentId = "main-content";

export function SkipNavigation() {
  return (
    <a
      href={"#" + mainContentId}
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:font-medium focus:text-link"
    >
      Skip to main content
    </a>
  );
}
