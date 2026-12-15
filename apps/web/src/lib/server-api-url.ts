let warnedMissingInternalUrl = false;

/**
 * Resolves the trusted server-side Express origin for Next.js middleware,
 * Server Components, and API proxy rewrites. Never exposed via NEXT_PUBLIC_.
 */
export function getServerApiBaseUrl(rawEnv: Record<string, string | undefined> = process.env): string {
  const configured = rawEnv.API_INTERNAL_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  if (rawEnv.NODE_ENV === "production" && !warnedMissingInternalUrl) {
    warnedMissingInternalUrl = true;
    console.warn(
      "[ASPRAS] API_INTERNAL_URL is not set in production; falling back to http://127.0.0.1:4000. Configure API_INTERNAL_URL to your deployed Express service URL."
    );
  }

  return "http://127.0.0.1:4000";
}
