export const site = {
  name: "ASPRAS",
  fullName: "Intelligent Academic Staff Profiling and Research Analytics System",
  homepageTitle: "ASPRAS — Academic Research and Expertise Discovery",
  description:
    "Discover academic staff, explore verified research publications and find research expertise across the university through ASPRAS.",
  summary:
    "Discover academic expertise, explore verified research publications and connect with researchers across the university.",
  institutionName: process.env.NEXT_PUBLIC_INSTITUTION_NAME?.trim() || null
} as const;

/**
 * Returns a configured public origin suitable for canonical/OpenGraph URLs,
 * deliberately omitting localhost/loopback addresses so development URLs
 * are never emitted as production canonicals.
 */
export function getConfiguredPublicBaseUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "::1"
    ) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}
